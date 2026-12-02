/**
 * EmergencyMed-QR — Client-Side Web Application Firewall (WAF) & Security Module
 *
 * Provides:
 *  1. Regex WAF payload inspection (XSS + SQL Injection protection)
 *  2. Brute-force rate limiting with 5-attempt lockout & live countdown timer
 *  3. Strict 3-credential Admin access verification
 *  4. Persistent localStorage security audit logging (ALLOWED / BLOCKED / LOCKOUT)
 */

const FIREWALL_LOGS_KEY = 'emergencymed_firewall_logs_v1';
const RATE_LIMIT_KEY = 'emergencymed_rate_limits_v1';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_SECONDS = 120; // 2-minute lockout window
const LOCKOUT_DURATION_MS = LOCKOUT_DURATION_SECONDS * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Authorized Hospital Admin / Duty Doctor Credentials
 */
export const AUTHORIZED_ADMINS = [
  { phone: '8668007876', password: '26122008', label: 'Duty Admin Officer 01' },
  { phone: '9345044154', password: '16122008', label: 'Duty Admin Officer 02' },
  { phone: '9345042371', password: '09072009', label: 'Duty Admin Officer 03' },
];

/**
 * Regex signatures for XSS (Cross-Site Scripting) attacks
 */
const XSS_RULES = [
  { name: 'Script Tag Injection', regex: /<\s*\/?\s*script\b/i },
  {
    name: 'Inline Event Handler',
    regex: /\bon(error|load|click|mouseover|focus|blur|submit|change|input)\s*=/i,
  },
  { name: 'JavaScript URI Scheme', regex: /javascript\s*:/i },
  { name: 'Iframe / Embed Injection', regex: /<\s*(iframe|object|embed)\b/i },
  { name: 'DOM / Eval Exploit', regex: /(\beval\s*\(|\bdocument\.cookie\b|data\s*:\s*text\/html)/i },
];

/**
 * Regex signatures for SQL Injection attacks
 */
const SQLI_RULES = [
  { name: 'SQL Tautology (OR/AND 1=1)', regex: /\b(or|and)\b\s+(['"`]?\w+['"`]?)\s*=\s*\2/i },
  { name: 'Quoted SQL Tautology', regex: /(['"`])\s*(or|and)\s+(['"`]?[\w\d]+['"`]?)\s*=\s*(['"`]?[\w\d]+['"`]?)/i },
  { name: 'SQL UNION SELECT', regex: /\bunion\b\s+(all\s+)?\bselect\b/i },
  { name: 'Destructive SQL Command', regex: /\b(drop|truncate|alter)\b\s+\b(table|database|schema)\b/i },
  { name: 'Stacked SQL Query', regex: /;\s*(drop|delete|insert|update|select|alter)\b/i },
  { name: 'SQL Comment Termination', regex: /'\s*(--|#|\/\*)/i },
];

function safeReadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

/**
 * Records a security event (ALLOWED, BLOCKED, or LOCKOUT) in localStorage.
 */
export function logSecurityEvent(event) {
  const logs = getFirewallLogs();
  const entry = {
    id: `FW-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    status: event.status || 'ALLOWED', // 'ALLOWED' | 'BLOCKED' | 'LOCKOUT'
    source: event.source || 'Application Form',
    attackType: event.attackType || 'None',
    severity: event.severity || 'INFO', // 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
    identifier: event.identifier || 'anonymous',
    details: event.details || '',
  };

  const nextLogs = [entry, ...logs].slice(0, 150);
  safeWriteStorage(FIREWALL_LOGS_KEY, nextLogs);
  return entry;
}

/**
 * Returns persisted firewall audit logs sorted newest-first.
 */
export function getFirewallLogs() {
  return safeReadStorage(FIREWALL_LOGS_KEY, []);
}

export function clearFirewallLogs() {
  safeWriteStorage(FIREWALL_LOGS_KEY, []);
}

function inspectString(value, fieldName) {
  const str = String(value);
  for (const rule of XSS_RULES) {
    if (rule.regex.test(str)) {
      return {
        attackType: `XSS (${rule.name})`,
        severity: 'CRITICAL',
        reason: `Blocked XSS signature "${rule.name}" in ${fieldName}`,
      };
    }
  }
  for (const rule of SQLI_RULES) {
    if (rule.regex.test(str)) {
      return {
        attackType: `SQL Injection (${rule.name})`,
        severity: 'CRITICAL',
        reason: `Blocked SQL injection signature "${rule.name}" in ${fieldName}`,
      };
    }
  }
  return null;
}

/**
 * Regex WAF filter inspecting a string or nested object of form inputs.
 * Blocks XSS (<script>, onerror=, javascript:) and SQLi (OR 1=1, DROP TABLE, UNION SELECT).
 */
export function inspectPayload(input, options = {}) {
  const { source = 'Input Validation', identifier = 'client', logAllowed = false } =
    typeof options === 'string' ? { source: options } : options;

  let hit = null;

  if (typeof input === 'string') {
    hit = inspectString(input, source);
  } else if (input && typeof input === 'object') {
    for (const [key, val] of Object.entries(input)) {
      if (val === null || val === undefined) continue;
      if (typeof val === 'string' || typeof val === 'number') {
        hit = inspectString(String(val), key);
        if (hit) break;
      } else if (typeof val === 'object') {
        const nested = inspectPayload(val, { source: `${source}.${key}`, identifier });
        if (!nested.allowed) {
          return nested;
        }
      }
    }
  }

  if (hit) {
    logSecurityEvent({
      status: 'BLOCKED',
      source,
      attackType: hit.attackType,
      severity: hit.severity,
      identifier,
      details: hit.reason,
    });
    return {
      allowed: false,
      blocked: true,
      attackType: hit.attackType,
      severity: hit.severity,
      reason: hit.reason,
    };
  }

  if (logAllowed) {
    logSecurityEvent({
      status: 'ALLOWED',
      source,
      attackType: 'Clean Input',
      severity: 'INFO',
      identifier,
      details: `Payload passed WAF inspection (${source})`,
    });
  }

  return { allowed: true, blocked: false };
}

/**
 * Checks whether an identifier (login phone / unlock target) is currently locked out.
 * Returns remaining attempts and remaining lockout countdown in seconds.
 */
export function checkRateLimit(identifier) {
  const key = String(identifier || 'global').trim() || 'global';
  const map = safeReadStorage(RATE_LIMIT_KEY, {});
  const record = map[key];
  const now = Date.now();

  if (!record) {
    return {
      allowed: true,
      locked: false,
      attempts: 0,
      remainingAttempts: MAX_FAILED_ATTEMPTS,
      remainingSeconds: 0,
    };
  }

  if (record.lockedUntil && record.lockedUntil > now) {
    const remainingSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return {
      allowed: false,
      locked: true,
      attempts: record.count,
      remainingAttempts: 0,
      remainingSeconds,
      message: `Too many failed attempts. Account temporarily locked for ${remainingSeconds}s.`,
    };
  }

  // Expired lockout or stale attempt window resets cleanly
  if ((record.lockedUntil && record.lockedUntil <= now) || now - record.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    delete map[key];
    safeWriteStorage(RATE_LIMIT_KEY, map);
    return {
      allowed: true,
      locked: false,
      attempts: 0,
      remainingAttempts: MAX_FAILED_ATTEMPTS,
      remainingSeconds: 0,
    };
  }

  return {
    allowed: true,
    locked: false,
    attempts: record.count,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - record.count),
    remainingSeconds: 0,
  };
}

/**
 * Records a failed authentication/unlock attempt and locks out after 5 failures.
 */
export function recordFailedAttempt(identifier, source = 'Authentication') {
  const key = String(identifier || 'global').trim() || 'global';
  const map = safeReadStorage(RATE_LIMIT_KEY, {});
  const now = Date.now();
  const existing = map[key];

  let next;
  if (!existing || now - existing.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    next = { count: 1, firstAttemptAt: now, lockedUntil: null };
  } else {
    next = { ...existing, count: existing.count + 1 };
  }

  if (next.count >= MAX_FAILED_ATTEMPTS) {
    next.lockedUntil = now + LOCKOUT_DURATION_MS;
    logSecurityEvent({
      status: 'LOCKOUT',
      source,
      attackType: 'Brute-Force Threshold Exceeded',
      severity: 'HIGH',
      identifier: key,
      details: `${MAX_FAILED_ATTEMPTS} consecutive failed attempts; locked for ${LOCKOUT_DURATION_SECONDS}s`,
    });
  } else {
    logSecurityEvent({
      status: 'BLOCKED',
      source,
      attackType: 'Failed Credential Verification',
      severity: 'MEDIUM',
      identifier: key,
      details: `Attempt ${next.count}/${MAX_FAILED_ATTEMPTS} failed (${MAX_FAILED_ATTEMPTS - next.count} remaining)`,
    });
  }

  map[key] = next;
  safeWriteStorage(RATE_LIMIT_KEY, map);
  return checkRateLimit(key);
}

export function resetRateLimit(identifier) {
  const key = String(identifier || 'global').trim() || 'global';
  const map = safeReadStorage(RATE_LIMIT_KEY, {});
  if (map[key]) {
    delete map[key];
    safeWriteStorage(RATE_LIMIT_KEY, map);
  }
}

export function getActiveLockouts() {
  const map = safeReadStorage(RATE_LIMIT_KEY, {});
  const now = Date.now();
  const active = [];
  let changed = false;

  for (const [identifier, record] of Object.entries(map)) {
    if (record.lockedUntil && record.lockedUntil > now) {
      active.push({
        identifier,
        attempts: record.count,
        remainingSeconds: Math.ceil((record.lockedUntil - now) / 1000),
      });
    } else if (record.lockedUntil && record.lockedUntil <= now) {
      delete map[identifier];
      changed = true;
    }
  }

  if (changed) {
    safeWriteStorage(RATE_LIMIT_KEY, map);
  }
  return active;
}

/**
 * Validates Admin/Doctor access strictly against the 3 authorized credentials.
 */
export function verifyAdminAccess(phone, password) {
  const cleanPhone = String(phone || '').replace(/\s+/g, '').trim();
  const rawPassword = String(password || '');
  const rateKey = `admin:${cleanPhone || 'unknown'}`;

  const wafCheck = inspectPayload({ phone: cleanPhone, password: rawPassword }, {
    source: 'Admin Access',
    identifier: cleanPhone || 'admin-form',
  });
  if (!wafCheck.allowed) {
    return {
      authorized: false,
      blockedByWaf: true,
      error: `Blocked by Firewall: ${wafCheck.reason}`,
    };
  }

  const rateStatus = checkRateLimit(rateKey);
  if (rateStatus.locked) {
    return {
      authorized: false,
      locked: true,
      remainingSeconds: rateStatus.remainingSeconds,
      error: rateStatus.message,
    };
  }

  const matched = AUTHORIZED_ADMINS.find(
    (a) => a.phone === cleanPhone && a.password === rawPassword
  );

  if (!matched) {
    const afterFail = recordFailedAttempt(rateKey, 'Admin Access');
    if (afterFail.locked) {
      return {
        authorized: false,
        locked: true,
        remainingSeconds: afterFail.remainingSeconds,
        error: `Access denied. Invalid admin credentials. Locked for ${afterFail.remainingSeconds}s.`,
      };
    }
    return {
      authorized: false,
      locked: false,
      remainingAttempts: afterFail.remainingAttempts,
      error: 'Access denied. Invalid admin credentials.',
    };
  }

  resetRateLimit(rateKey);
  logSecurityEvent({
    status: 'ALLOWED',
    source: 'Admin Access',
    attackType: 'None',
    severity: 'INFO',
    identifier: matched.phone,
    details: `Authorized login for ${matched.label}`,
  });

  return {
    authorized: true,
    admin: { phone: matched.phone, label: matched.label },
  };
}

/**
 * Runs a simulated injection attack against inspectPayload for live Admin demonstration.
 */
export function runFirewallBlockSimulation() {
  const samplePayload = "<script>alert('XSS')</script> ' OR 1=1; DROP TABLE patients; --";
  return inspectPayload(samplePayload, {
    source: 'Admin Firewall Test Simulation',
    identifier: 'SIMULATED-ATTACKER',
  });
}
