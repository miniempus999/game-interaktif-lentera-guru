import type {
  BrokerOption,
  BuildingArchetype,
  GameConfig,
  ShopItem,
} from '../types/aes';

export const BUILDING_ARCHETYPES: BuildingArchetype[] = [
  { code: 'G1', type: 'Perpustakaan Pusat', style: 'library', color: '#0284c7', icon: '📚' },
  { code: 'G2', type: 'Grand Cafe & Resto', style: 'cafe', color: '#ea580c', icon: '☕' },
  { code: 'G3', type: 'Rumah Sakit Medika', style: 'hospital', color: '#e11d48', icon: '🏥' },
  { code: 'G4', type: 'Mega Mall & Plaza', style: 'mall', color: '#9333ea', icon: '🛍️' },
  { code: 'G5', type: 'Menara Kantor Tech', style: 'office', color: '#059669', icon: '🏢' },
  { code: 'G6', type: 'Bioskop Cinema XXI', style: 'cinema', color: '#db2777', icon: '🎬' },
  { code: 'G7', type: 'Supermarket FreshMart', style: 'supermarket', color: '#ca8a04', icon: '🛒' },
  { code: 'G8', type: 'Museum Sains & Robotika', style: 'museum', color: '#4f46e5', icon: '🔬' },
  { code: 'G9', type: 'Stasiun TV & Media', style: 'tvstation', color: '#0d9488', icon: '📡' },
  { code: 'G10', type: 'Stadion Olahraga Kota', style: 'stadium', color: '#16a34a', icon: '🏟️' },
  { code: 'G11', type: 'Balai Kota Metropolis', style: 'cityhall', color: '#2563eb', icon: '🏛️' },
  { code: 'G12', type: 'Hotel Grand Surya', style: 'hotel', color: '#d97706', icon: '🏨' },
  { code: 'G13', type: 'Bank Sentral Finansial', style: 'bank', color: '#0891b2', icon: '🏦' },
  { code: 'G14', type: 'Kampus Universitas Raya', style: 'university', color: '#7c3aed', icon: '🎓' },
  { code: 'G15', type: 'Gedung Opera & Konser', style: 'opera', color: '#e11d48', icon: '🎭' },
  { code: 'G16', type: 'Pusat Riset Antariksa', style: 'spacelab', color: '#0284c7', icon: '🚀' },
  { code: 'G17', type: 'Markas Pemadam Kebakaran', style: 'firestation', color: '#dc2626', icon: '🚒' },
  { code: 'G18', type: 'Markas Kepolisian Kota', style: 'police', color: '#1d4ed8', icon: '🚓' },
  { code: 'G19', type: 'Terminal Skyport Helipad', style: 'skyport', color: '#059669', icon: '🚁' },
  { code: 'G20', type: 'Menara Kembar Petronas', style: 'twintower', color: '#0ea5e9', icon: '🏙️' },
];

export const BASE_COORDS: Array<{ x: number; z: number }> = [
  { x: -42, z: 6 },
  { x: 42, z: 6 },
  { x: -42, z: -54 },
  { x: 42, z: -54 },
  { x: -42, z: -114 },
  { x: 42, z: -114 },
  { x: -126, z: 6 },
  { x: 126, z: 6 },
  { x: -126, z: -54 },
  { x: 126, z: -54 },
  { x: -126, z: -114 },
  { x: 126, z: -114 },
  { x: -42, z: -174 },
  { x: 42, z: -174 },
  { x: -126, z: -174 },
  { x: 126, z: -174 },
  { x: -42, z: -234 },
  { x: 42, z: -234 },
  { x: -126, z: -234 },
  { x: 126, z: -234 },
];

export function getBuildingSlotCoordinate(index: number): { x: number; z: number } {
  if (index < BASE_COORDS.length) return BASE_COORDS[index];
  const row = Math.floor((index - BASE_COORDS.length) / 4);
  const col = (index - BASE_COORDS.length) % 4;
  return {
    x: [-126, -42, 42, 126][col],
    z: -294 - row * 60,
  };
}

export const DEFAULT_GAME_DATA: GameConfig = {
  subject: 'Informatika - Berpikir Komputasional',
  gradeLevel: 'SMP / SMA',
  timerMinutes: 30,
  students: ['Ahmad Fauzi', 'Budi Santoso', 'Citra Lestari', 'Dewi Anggraini', 'Eko Prasetyo'],
  buildings: [
    {
      id: 'b1',
      type: 'Perpustakaan Pusat',
      style: 'library',
      name: 'Perpustakaan Pusat (Pengantar)',
      color: '#0284c7',
      image: '',
      content:
        'Selamat datang di Gedung G1: Perpustakaan Pusat!\n\nBerpikir Komputasional adalah metode menyelesaikan masalah secara sistematis, logis, dan terstruktur.\n\n4 Pilar Utama:\n1. Dekomposisi (G2)\n2. Pengenalan Pola (G3)\n3. Abstraksi (G4)\n4. Algoritma (G5)',
      quiz: {
        q: 'Berikut ini yang BUKAN termasuk 4 pilar berpikir komputasional adalah...',
        options: ['Dekomposisi', 'Pengenalan Pola', 'Hafalan', 'Algoritma'],
        correct: 2,
      },
    },
    {
      id: 'b2',
      type: 'Grand Cafe & Resto',
      style: 'cafe',
      name: 'Grand Cafe & Resto (Dekomposisi)',
      color: '#ea580c',
      image: '',
      content:
        'Selamat datang di Gedung G2: Grand Cafe!\n\nDekomposisi adalah kemampuan memecah masalah besar menjadi bagian-bagian yang lebih kecil dan mudah dikelola.\n\nContoh: Menyiapkan acara pensi dibagi menjadi tim konsumsi, acara, dekorasi, dan dokumentasi.',
      quiz: {
        q: 'Memecah masalah besar menjadi bagian-bagian yang lebih kecil disebut...',
        options: ['Abstraksi', 'Dekomposisi', 'Algoritma', 'Pengenalan Pola'],
        correct: 1,
      },
    },
    {
      id: 'b3',
      type: 'Rumah Sakit Medika',
      style: 'hospital',
      name: 'RS Medika Utama (Pengenalan Pola)',
      color: '#e11d48',
      image: '',
      content:
        'Selamat datang di Gedung G3: Rumah Sakit Medika!\n\nPengenalan Pola adalah mencari kesamaan atau keteraturan di antara berbagai masalah atau data.\n\nDengan mengenali pola, kita bisa memprediksi langkah selanjutnya lebih cepat dan akurat.',
      quiz: {
        q: 'Mencari kesamaan atau keteraturan di antara berbagai masalah disebut...',
        options: ['Pengenalan Pola', 'Dekomposisi', 'Abstraksi', 'Algoritma'],
        correct: 0,
      },
    },
    {
      id: 'b4',
      type: 'Mega Mall & Plaza',
      style: 'mall',
      name: 'Mega Mall & Plaza (Abstraksi)',
      color: '#9333ea',
      image: '',
      content:
        'Selamat datang di Gedung G4: Mega Mall!\n\nAbstraksi adalah menyaring informasi dengan fokus hanya pada hal penting dan mengabaikan detail yang tidak relevan.\n\nContoh: Peta rute bus hanya menampilkan halte dan jalur, bukan warna setiap rumah.',
      quiz: {
        q: 'Fokus pada hal penting dan mengabaikan detail yang tidak relevan disebut...',
        options: ['Algoritma', 'Pengenalan Pola', 'Dekomposisi', 'Abstraksi'],
        correct: 3,
      },
    },
    {
      id: 'b5',
      type: 'Menara Kantor Tech',
      style: 'office',
      name: 'Menara Kantor Tech (Algoritma)',
      color: '#059669',
      image: '',
      content:
        'Selamat datang di Gedung G5: Menara Kantor Tech!\n\nBerpikir Algoritmik adalah menyusun langkah-langkah penyelesaian masalah secara berurutan, jelas, dan logis.\n\nAlgoritma dapat ditulis sebagai teks langkah, pseudocode, atau diagram alir (flowchart).',
      quiz: {
        q: 'Menyusun langkah-langkah penyelesaian masalah secara berurutan dan logis disebut...',
        options: ['Dekomposisi', 'Abstraksi', 'Pengenalan Pola', 'Algoritma'],
        correct: 3,
      },
    },
  ],
  questions: [
    {
      q: 'Kemampuan memecah masalah besar menjadi bagian-bagian yang lebih kecil disebut...',
      image: '',
      options: ['Dekomposisi', 'Abstraksi', 'Pengenalan Pola', 'Algoritma'],
      correct: 0,
    },
    {
      q: 'Dokter mendiagnosis penyakit pasien dengan melihat kemiripan gejala pasien sebelumnya. Ini adalah...',
      image: '',
      options: ['Dekomposisi', 'Pengenalan Pola', 'Abstraksi', 'Pemrograman'],
      correct: 1,
    },
    {
      q: 'Fokus pada informasi penting dan mengabaikan detail yang tidak relevan disebut...',
      image: '',
      options: ['Algoritma', 'Dekomposisi', 'Abstraksi', 'Kompilasi'],
      correct: 2,
    },
    {
      q: 'Urutan langkah-langkah logis untuk menyelesaikan tugas dari awal sampai akhir disebut...',
      image: '',
      options: ['Abstraksi', 'Dekomposisi', 'Pengenalan Pola', 'Algoritma'],
      correct: 3,
    },
    {
      q: 'Perhatikan barisan: $3, 6, 12, 24, 48, \\dots$ Suku berikutnya adalah...',
      image: '',
      options: ['$72$', '$84$', '$96$', '$108$'],
      correct: 2,
    },
  ],
};

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'car', icon: '🚗', name: 'Mobil Keliling Kota', desc: 'Naik mobil dan keliling kota lebih cepat!', slot: 'car', price: 1 },
  { id: 'bus', icon: '🚌', name: 'Bus Wisata Kota', desc: 'Bus terbuka untuk 6 penumpang. Ajak teman keliling kota bersama!', slot: 'car', price: 3 },
  { id: 'hat_cap', icon: '🧢', name: 'Topi Baseball', desc: 'Topi santai untuk robotmu.', slot: 'head', price: 1 },
  { id: 'hat_magic', icon: '🎩', name: 'Topi Pesulap', desc: 'Siapa tahu ada kelinci di dalamnya.', slot: 'head', price: 1 },
  { id: 'crown', icon: '👑', name: 'Mahkota Emas', desc: 'Untuk sang juara kota!', slot: 'head', price: 1 },
  { id: 'glasses', icon: '🕶️', name: 'Kacamata Keren', desc: 'Gaya paling kece di kota.', slot: 'face', price: 1 },
  { id: 'bowtie', icon: '🎀', name: 'Dasi Kupu-kupu', desc: 'Tampil rapi dan elegan.', slot: 'neck', price: 1 },
  { id: 'cape', icon: '🦸', name: 'Jubah Pahlawan', desc: 'Berkibar di punggungmu.', slot: 'back', price: 1 },
  { id: 'backpack', icon: '🎒', name: 'Ransel Petualang', desc: 'Ransel oranye untuk bekal belajarmu.', slot: 'pack', price: 1 },
  { id: 'watch', icon: '⌚', name: 'Jam Tangan Digital', desc: 'Layar biru menyala di pergelangan tangan.', slot: 'wrist', price: 1 },
  { id: 'jacket', icon: '🧥', name: 'Jaket Keren', desc: 'Jaket biru dengan garis putih.', slot: 'body', price: 1 },
];

export const AES_BROKERS: BrokerOption[] = [
  { name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081' },
];

export const AVATAR_COLORS = [
  '#38bdf8',
  '#34d399',
  '#f59e0b',
  '#f43f5e',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#facc15',
];

export const SOCIAL_EMOJIS = ['👋', '😄', '🎉', '🔥', '💡', '👏', '❤️', '🚀'];

export function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'AES-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
