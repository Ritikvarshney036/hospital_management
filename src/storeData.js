// ============================================================
//  EDIT THIS FILE to put in your real shop details.
//  Everything shown on the website comes from here.
// ============================================================

// Store timings used for every day: 9:30 AM – 3:30 PM and 6:00 PM – 8:30 PM
const dailySlots = [
  { open: '09:30', close: '15:30' },
  { open: '18:00', close: '20:30' },
];

export const store = {
  name: 'Good Health Medical Store',
  tagline: 'Licensed hospital medical store, open all 7 days',
  hospital: 'Shri Kedarnath Hostipal, ITI Road, Opposite Lal Tal, Aligarh',
  established: 2002,

  // Licences & registrations, shown in the "Licence" section
  licenses: [
    { label: 'Drug Licence No. (Form 20)', value: 'ALJN-2017/20/00033', note: 'Retail sale of allopathic drugs' },
    { label: 'Drug Licence No. (Form 21)', value: 'ALJN-2017/21/00033', note: 'Retail sale of Schedule C & C1 drugs' },
    // { label: 'GSTIN', value: '27ABCDE1234F1Z5', note: 'Goods & Services Tax registration' },
    // { label: 'FSSAI Licence No.', value: '11521999000123', note: 'Nutrition & food supplements' },
  ],
  licenseValidTill: '21 June 2027',
  issuingAuthority: 'Uttar Pradesh Food Safety and Drug Administration',

  pharmacist: {
    name: 'Mr. Bhuvnesh Varshney',
    qualification: 'D.Pharm',
    registrationNo: 'REG/210622/0025491',
  },
  owner: 'Mr. Bhuvnesh Varshney',

  // Photo shown at the top of the page: src/assets/owner-photo.jpg
  // (to change it, replace that file and keep the same name; ~400px wide is enough)
  photoCaption: 'Owner & Registered Pharmacist',

  contact: {
    phone: '+91 9259136875',
    whatsapp: '919259136875', // digits only, with country code (91 for India)
    email: 'bhuvneshvarshney8@gmail.com',
    address: 'Shri Kedarnath Hostipal, ITI Road, Opposite Lal Tal, Aligarh',
    mapQuery: 'Shri Kedarnath Hospital, ITI Road, Aligarh', // used for the "open in Google Maps" link
    // Only the src="..." part of Google Maps "Embed a map" code. Leave '' to hide the map.
    mapEmbedUrl:
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d221.12198044269186!2d78.06315157938236!3d27.89890985142897!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3974a45f10f86459%3A0x7a942f9ef55cf88d!2sShri%20Kedarnath%20Hospital!5e0!3m2!1sen!2sin!4v1795885776868!5m2!1sen!2sin',
  },

  // 24h format. Each day can have one or more time slots (shifts).
  // Use slots: [] for a closed day.
  hours: [
    { day: 'Monday', slots: dailySlots },
    { day: 'Tuesday', slots: dailySlots },
    { day: 'Wednesday', slots: dailySlots },
    { day: 'Thursday', slots: dailySlots },
    { day: 'Friday', slots: dailySlots },
    { day: 'Saturday', slots: dailySlots },
    { day: 'Sunday', slots: dailySlots },
  ],

  stats: [
    // { value: 5000, suffix: '+', label: 'Medicines in stock' },
    { value: 22, suffix: ' yrs', label: 'Serving patients' },
    { value: 7, suffix: ' days', label: 'Open every week' },
    { value: 100, suffix: '%', label: 'Genuine products' },
  ],
};

export const services = [
  { icon: '💊', title: 'Prescription Medicines', text: 'Full range of allopathic medicines, dispensed by a registered pharmacist.' },
  { icon: '🚑', title: 'Emergency Drugs', text: 'Critical care and ICU medicines available for hospital patients during store hours.' },
  { icon: '🩺', title: 'Surgical Items', text: 'Dressings, syringes, catheters, gloves and OT consumables.' },
  { icon: '🧪', title: 'Cold-Chain Storage', text: 'Insulin, vaccines and injectables kept at the correct temperature.' },
  { icon: '🏠', title: 'Home Delivery', text: 'Discharge medicines delivered to your home within the city.' },
  { icon: '🧾', title: 'Insurance & Cashless', text: 'Billing support for TPA, insurance and cashless hospital patients.' },
];

export const categories = ['All', 'Medicines', 'Surgical', 'Devices', 'Baby & Mother', 'Wellness'];

export const products = [
  { name: 'Paracetamol 650 mg', category: 'Medicines', info: 'Strip of 15 tablets', rx: false },
  { name: 'Amoxicillin 500 mg', category: 'Medicines', info: 'Strip of 10 capsules', rx: true },
  { name: 'Insulin Glargine Pen', category: 'Medicines', info: 'Cold-chain stored', rx: true },
  { name: 'ORS Sachets', category: 'Medicines', info: 'WHO formula, pack of 10', rx: false },
  { name: 'Sterile Gauze Swabs', category: 'Surgical', info: '10 cm × 10 cm, pack of 100', rx: false },
  { name: 'Disposable Syringes', category: 'Surgical', info: '2 ml / 5 ml / 10 ml', rx: false },
  { name: 'Surgical Gloves', category: 'Surgical', info: 'Sterile latex, sizes 6–8', rx: false },
  { name: 'Digital BP Monitor', category: 'Devices', info: 'Automatic upper-arm', rx: false },
  { name: 'Glucometer Kit', category: 'Devices', info: 'With 25 test strips', rx: false },
  { name: 'Pulse Oximeter', category: 'Devices', info: 'Fingertip, SpO₂ + pulse', rx: false },
  { name: 'Nebulizer Machine', category: 'Devices', info: 'Compressor type', rx: false },
  { name: 'Baby Diapers', category: 'Baby & Mother', info: 'Sizes NB to XL', rx: false },
  { name: 'Infant Formula', category: 'Baby & Mother', info: 'Stage 1 & 2', rx: false },
  { name: 'Prenatal Vitamins', category: 'Baby & Mother', info: 'Folic acid + iron', rx: false },
  { name: 'Multivitamin Tablets', category: 'Wellness', info: 'Bottle of 60', rx: false },
  { name: 'Protein Supplement', category: 'Wellness', info: 'Diabetic-friendly, 400 g', rx: false },
];

export const faqs = [
  { q: 'Do I need a prescription to buy medicines?', a: 'Prescription (Schedule H, H1 and X) medicines are dispensed only against a valid prescription from a registered medical practitioner. Over-the-counter items do not need one.' },
  { q: 'What are the store timings?', a: 'We are open all 7 days, from 9:30 AM to 3:30 PM and again from 6:00 PM to 8:30 PM. The store is closed between 3:30 PM and 6:00 PM.' },
  { q: 'Can I return medicines?', a: 'Unopened medicines in their original strip with a valid bill can be returned within 7 days, except cold-chain and cut-strip items.' },
  { q: 'How can I check that your licence is genuine?', a: 'Our drug licence numbers are listed on this page and displayed at the store counter. You can verify them with the State Food & Drug Administration.' },
  { q: 'Do you accept UPI and cards?', a: 'Yes, we accept cash, UPI, all debit/credit cards and hospital cashless billing.' },
];
