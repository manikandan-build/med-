/**
 * EmergencyMed-QR — Client-Side Patient Profile Storage (localStorage)
 *
 * Pre-seeds 5 fictional Indian patient profiles on first load and persists
 * newly registered patients and session state across browser refreshes.
 */

const PATIENTS_KEY = 'emergencymed_patients_v1';
const SESSION_KEY = 'emergencymed_session_v1';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const SEED_PATIENTS = [
  {
    id: 'PEP-1001',
    phone: '9820112233',
    password: 'Patient@101',
    fullName: 'Arjun Kumar',
    age: 42,
    dob: '1984-03-14',
    bloodGroup: 'O+',
    allergies: 'Penicillin (Anaphylaxis), Shellfish',
    medicalEmergencies: 'Coronary Artery Disease, Type 2 Diabetes (Hypoglycemia Risk)',
    currentMedications: 'Aspirin 75mg OD, Metformin 500mg BD, Atorvastatin 20mg HS',
    emergencyContact: 'Meera Kumar (Spouse) — +91 98201 99887',
    securedHistory:
      '2022 PCI with drug-eluting stent to LAD at Kokilaben Hospital, Mumbai. HbA1c 7.4% (Oct 2026). Mild depressive episode managed in 2023; discontinued SSRI under supervision. Family history of premature CAD.',
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-11-12T14:30:00.000Z',
  },
  {
    id: 'PEP-1002',
    phone: '9840223344',
    password: 'Patient@102',
    fullName: 'Priya Sharma',
    age: 29,
    dob: '1997-07-22',
    bloodGroup: 'B-',
    allergies: 'Ibuprofen / NSAIDs (Severe Bronchospasm), Dust Mites',
    medicalEmergencies: 'Severe Persistent Asthma, History of Status Asthmaticus',
    currentMedications:
      'Budesonide/Formoterol 200mcg Inhaler BD, Salbutamol MDI PRN, Montelukast 10mg HS',
    emergencyContact: 'Karthik Sharma (Brother) — +91 98402 77665',
    securedHistory:
      'ICU admission in Jan 2025 at Apollo Chennai for acute severe asthma exacerbation requiring non-invasive ventilation. Serum IgE 640 IU/mL. Confirmed Aspirin-Exacerbated Respiratory Disease (AERD); strictly avoid all COX-1 NSAIDs.',
    createdAt: '2026-10-04T11:15:00.000Z',
    updatedAt: '2026-11-18T10:10:00.000Z',
  },
  {
    id: 'PEP-1003',
    phone: '9815556677',
    password: 'Patient@103',
    fullName: 'Vikram Singh',
    age: 35,
    dob: '1991-09-30',
    bloodGroup: 'O-',
    allergies: 'Peanuts (Severe Anaphylaxis); No Known Drug Allergies',
    medicalEmergencies: 'Generalized Tonic-Clonic Epilepsy, Severe Peanut Anaphylaxis',
    currentMedications:
      'Levetiracetam 500mg BD, Midazolam Nasal Spray PRN, Epinephrine Auto-Injector 0.3mg',
    emergencyContact: 'Harpreet Kaur (Mother) — +91 98155 44332',
    securedHistory:
      'Post-traumatic epilepsy secondary to 2019 road traffic accident (right temporal gliosis noted on MRI brain). Last breakthrough seizure in March 2026 after sleep deprivation. Restricted from operating heavy machinery.',
    createdAt: '2026-10-08T16:40:00.000Z',
    updatedAt: '2026-11-20T08:45:00.000Z',
  },
  {
    id: 'PEP-1004',
    phone: '9765334455',
    password: 'Patient@104',
    fullName: 'Rohan Deshmukh',
    age: 58,
    dob: '1968-11-05',
    bloodGroup: 'A+',
    allergies: 'Sulfa Drugs (Stevens-Johnson Warning), Iodinated Contrast Dye',
    medicalEmergencies:
      'Atrial Fibrillation (On Anticoagulation), Chronic Kidney Disease Stage 3b, Hypertension',
    currentMedications: 'Apixaban 5mg BD, Telmisartan 40mg OD, Bisoprolol 2.5mg OD',
    emergencyContact: 'Sunita Deshmukh (Spouse) — +91 97653 11220',
    securedHistory:
      'Baseline eGFR 38 mL/min/1.73m2. Prior transient ischemic attack (TIA) in 2024; high hemorrhage risk during trauma due to Apixaban. Requires steroid/antihistamine pre-medication if iodinated contrast imaging is unavoidable.',
    createdAt: '2026-10-12T12:20:00.000Z',
    updatedAt: '2026-11-22T17:05:00.000Z',
  },
  {
    id: 'PEP-1005',
    phone: '9830445566',
    password: 'Patient@105',
    fullName: 'Ananya Chatterjee',
    age: 24,
    dob: '2002-01-19',
    bloodGroup: 'AB+',
    allergies: 'Latex (Contact Urticaria), Amoxicillin',
    medicalEmergencies: 'Type 1 Diabetes Mellitus (Diabetic Ketoacidosis Risk)',
    currentMedications: 'Insulin Glargine 18 Units HS, Insulin Aspart Sliding Scale AC',
    emergencyContact: 'Debashis Chatterjee (Father) — +91 98304 66554',
    securedHistory:
      'Diagnosed with T1DM at age 11. Two prior DKA hospitalizations (2021, 2024) triggered by viral gastroenteritis. Wears continuous glucose monitor (CGM) on left upper arm. Borderline positive celiac serology; maintains gluten-restricted diet.',
    createdAt: '2026-10-15T08:00:00.000Z',
    updatedAt: '2026-11-25T19:15:00.000Z',
  },
];

export function initializePatients() {
  try {
    const existing = localStorage.getItem(PATIENTS_KEY);
    if (!existing) {
      localStorage.setItem(PATIENTS_KEY, JSON.stringify(SEED_PATIENTS));
      return SEED_PATIENTS;
    }
    const parsed = JSON.parse(existing);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(PATIENTS_KEY, JSON.stringify(SEED_PATIENTS));
      return SEED_PATIENTS;
    }
    return parsed;
  } catch {
    return SEED_PATIENTS;
  }
}

export function getAllPatients() {
  return initializePatients();
}

export function getPatientById(patientId) {
  const cleanId = String(patientId || '').trim().toUpperCase();
  return getAllPatients().find((p) => p.id.toUpperCase() === cleanId) || null;
}

export function getPatientByPhone(phone) {
  const cleanPhone = String(phone || '').replace(/\s+/g, '').trim();
  return getAllPatients().find((p) => p.phone === cleanPhone) || null;
}

export function generateNextPatientId() {
  const patients = getAllPatients();
  let maxNum = 1000;
  for (const p of patients) {
    const num = parseInt(String(p.id).replace('PEP-', ''), 10);
    if (!Number.isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return `PEP-${maxNum + 1}`;
}

export function registerPatient(formData) {
  const patients = getAllPatients();
  const cleanPhone = String(formData.phone || '').replace(/\s+/g, '').trim();

  if (patients.some((p) => p.phone === cleanPhone)) {
    throw new Error('This phone number is already registered. Please use Patient Login.');
  }

  const now = new Date().toISOString();
  const newPatient = {
    id: generateNextPatientId(),
    phone: cleanPhone,
    password: String(formData.password),
    fullName: String(formData.fullName).trim(),
    age: Number(formData.age),
    dob: String(formData.dob).trim(),
    bloodGroup: formData.bloodGroup,
    allergies: String(formData.allergies).trim(),
    medicalEmergencies: String(formData.medicalEmergencies).trim(),
    currentMedications: String(formData.currentMedications).trim(),
    emergencyContact: String(formData.emergencyContact).trim(),
    securedHistory: String(formData.securedHistory).trim(),
    createdAt: now,
    updatedAt: now,
  };

  const updated = [...patients, newPatient];
  localStorage.setItem(PATIENTS_KEY, JSON.stringify(updated));
  return newPatient;
}

export function getSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : { authenticated: false };
  } catch {
    return { authenticated: false };
  }
}

export function saveSession(session) {
  try {
    if (!session || !session.authenticated) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}
