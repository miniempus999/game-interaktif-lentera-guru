import JSZip from 'jszip';
import type { GameConfig, MiniGameResult, PlayerState } from '../types/aes';

function escapeXml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function paragraphXml(text: string, opts?: { bold?: boolean; size?: number; color?: string; spaceAfter?: number }): string {
  const sz = (opts?.size ?? 22);
  const bold = opts?.bold ? '<w:b/>' : '';
  const color = opts?.color ? `<w:color w:val="${opts.color}"/>` : '';
  const after = opts?.spaceAfter ?? 120;
  return `<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr><w:r><w:rPr>${bold}${color}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function tableXml(headers: string[], rows: string[][]): string {
  const makeCell = (text: string, isHeader: boolean) => {
    const shade = isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="0F172A"/>' : '';
    const color = isHeader ? '<w:color w:val="FFFFFF"/>' : '<w:color w:val="1E293B"/>';
    const bold = isHeader ? '<w:b/>' : '';
    return `<w:tc><w:tcPr>${shade}<w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:r><w:rPr>${bold}${color}<w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p></w:tc>`;
  };
  const headerRow = `<w:tr>${headers.map((h) => makeCell(h, true)).join('')}</w:tr>`;
  const bodyRows = rows
    .map((r) => `<w:tr>${r.map((cell) => makeCell(cell, false)).join('')}</w:tr>`)
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr>${headerRow}${bodyRows}</w:tbl>`;
}

async function downloadDocx(filename: string, bodyXml: string): Promise<void> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr>
  </w:body>
</w:document>`,
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function nowStamp(): string {
  return new Date().toLocaleString('id-ID');
}

export async function exportReportDocx(cfg: GameConfig, players: PlayerState[]): Promise<void> {
  const rows = players.map((p, idx) => {
    const correctCount = p.answers.filter((a) => a.isCorrect).length;
    const totalAns = p.answers.length;
    const accuracy = totalAns > 0 ? `${Math.round((correctCount / totalAns) * 100)}%` : '-';
    return [
      String(idx + 1),
      p.name,
      String(p.score),
      String(p.coins),
      `${p.visitedBuildings.length}/${cfg.buildings.length}`,
      `${correctCount}/${totalAns} (${accuracy})`,
      p.boatFinished ? `Finish #${p.boatFinishRank ?? '-'}` : `${Math.round(p.boatProgress)}%`,
    ];
  });
  const body =
    paragraphXml('LAPORAN NILAI SISWA — AES CLASS', { bold: true, size: 30, color: '0284C7', spaceAfter: 80 }) +
    paragraphXml(`Mata Pelajaran: ${cfg.subject} | Jenjang: ${cfg.gradeLevel}`, { size: 22, color: '334155', spaceAfter: 60 }) +
    paragraphXml(`Tanggal Unduh: ${nowStamp()}`, { size: 18, color: '64748B', spaceAfter: 200 }) +
    tableXml(
      ['No', 'Nama Siswa', 'Skor', 'Koin', 'Gedung', 'Jawaban Benar', 'Perahu'],
      rows.length ? rows : [['-', 'Belum ada data siswa aktif', '-', '-', '-', '-', '-']],
    );
  await downloadDocx(`Laporan_Nilai_AES_${cfg.subject.replace(/\W+/g, '_')}.docx`, body);
}

export async function exportReflectionDocx(cfg: GameConfig, players: PlayerState[]): Promise<void> {
  const rows = players
    .filter((p) => p.reflection)
    .map((p, idx) => [
      String(idx + 1),
      p.name,
      p.reflection?.mood || '-',
      p.reflection?.learned || '-',
      p.reflection?.difficulty || '-',
      p.reflection?.feedback || '-',
    ]);
  const body =
    paragraphXml('LAPORAN REFLEKSI SISWA — AES CLASS', { bold: true, size: 30, color: '7C3AED', spaceAfter: 80 }) +
    paragraphXml(`Mata Pelajaran: ${cfg.subject} | Jenjang: ${cfg.gradeLevel}`, { size: 22, color: '334155', spaceAfter: 60 }) +
    paragraphXml(`Tanggal Unduh: ${nowStamp()}`, { size: 18, color: '64748B', spaceAfter: 200 }) +
    tableXml(
      ['No', 'Nama Siswa', 'Perasaan', 'Yang Dipelajari', 'Kesulitan', 'Saran'],
      rows.length ? rows : [['-', 'Belum ada refleksi yang masuk', '-', '-', '-', '-']],
    );
  await downloadDocx(`Laporan_Refleksi_AES_${cfg.subject.replace(/\W+/g, '_')}.docx`, body);
}

export async function exportNotesDocx(cfg: GameConfig, players: PlayerState[]): Promise<void> {
  let body =
    paragraphXml('CATATAN GEDUNG SISWA — AES CLASS', { bold: true, size: 30, color: '0284C7', spaceAfter: 80 }) +
    paragraphXml(`Mata Pelajaran: ${cfg.subject} | Tanggal: ${nowStamp()}`, { size: 20, color: '64748B', spaceAfter: 200 });
  const rows: string[][] = [];
  players.forEach((p) => {
    Object.entries(p.notes || {}).forEach(([bid, text]) => {
      if (!text.trim()) return;
      const b = cfg.buildings.find((x) => x.id === bid);
      rows.push([p.name, b ? b.name : bid, text.trim()]);
    });
  });
  body += tableXml(
    ['Nama Siswa', 'Gedung', 'Catatan'],
    rows.length ? rows : [['-', 'Belum ada catatan gedung dari siswa', '-']],
  );
  await downloadDocx(`Catatan_Gedung_AES_${cfg.subject.replace(/\W+/g, '_')}.docx`, body);
}

export async function exportFullRecapDocx(
  cfg: GameConfig,
  players: PlayerState[],
  raceResults: MiniGameResult[],
): Promise<void> {
  const scoreRows = players.map((p, idx) => {
    const correctCount = p.answers.filter((a) => a.isCorrect).length;
    return [
      String(idx + 1),
      p.name,
      String(p.score),
      String(p.coins),
      `${p.visitedBuildings.length}/${cfg.buildings.length}`,
      `${correctCount}/${p.answers.length}`,
    ];
  });
  const reflRows = players
    .filter((p) => p.reflection)
    .map((p) => [p.name, p.reflection?.mood || '-', p.reflection?.learned || '-', p.reflection?.difficulty || '-']);
  const noteRows: string[][] = [];
  players.forEach((p) => {
    Object.entries(p.notes || {}).forEach(([bid, text]) => {
      if (!text.trim()) return;
      const b = cfg.buildings.find((x) => x.id === bid);
      noteRows.push([p.name, b ? b.name : bid, text.trim()]);
    });
  });
  const raceRows = raceResults.map((r, i) => [
    String(i + 1),
    r.kind === 'run' ? 'Lomba Lari' : r.kind === 'car' ? 'Balap Mobil' : 'Balap Pesawat',
    r.playerName,
    String(r.score),
    `${r.correct}/${r.total}`,
    `${r.timeSec.toFixed(1)} dtk`,
  ]);

  const body =
    paragraphXml('REKAP LENGKAP SESI — AES CLASS', { bold: true, size: 32, color: 'D97706', spaceAfter: 80 }) +
    paragraphXml(`Mata Pelajaran: ${cfg.subject} | Jenjang: ${cfg.gradeLevel}`, { size: 22, color: '334155', spaceAfter: 60 }) +
    paragraphXml(`Tanggal Unduh: ${nowStamp()}`, { size: 18, color: '64748B', spaceAfter: 200 }) +
    paragraphXml('1. Nilai & Progres Siswa', { bold: true, size: 24, color: '0F172A', spaceAfter: 100 }) +
    tableXml(['No', 'Nama', 'Skor', 'Koin', 'Gedung', 'Benar/Total'], scoreRows.length ? scoreRows : [['-', 'Belum ada data', '-', '-', '-', '-']]) +
    paragraphXml('', { spaceAfter: 140 }) +
    paragraphXml('2. Refleksi Siswa', { bold: true, size: 24, color: '0F172A', spaceAfter: 100 }) +
    tableXml(['Nama', 'Perasaan', 'Yang Dipelajari', 'Kesulitan'], reflRows.length ? reflRows : [['-', 'Belum ada refleksi', '-', '-']]) +
    paragraphXml('', { spaceAfter: 140 }) +
    paragraphXml('3. Catatan Gedung', { bold: true, size: 24, color: '0F172A', spaceAfter: 100 }) +
    tableXml(['Nama', 'Gedung', 'Catatan'], noteRows.length ? noteRows : [['-', 'Belum ada catatan', '-']]) +
    paragraphXml('', { spaceAfter: 140 }) +
    paragraphXml('4. Hasil Mini-Game Lomba', { bold: true, size: 24, color: '0F172A', spaceAfter: 100 }) +
    tableXml(['No', 'Lomba', 'Nama', 'Skor', 'Benar', 'Waktu'], raceRows.length ? raceRows : [['-', 'Belum ada hasil lomba', '-', '-', '-', '-']]);

  await downloadDocx(`Rekap_Lengkap_AES_${cfg.subject.replace(/\W+/g, '_')}.docx`, body);
}

export async function exportRaceResultsDocx(cfg: GameConfig, raceResults: MiniGameResult[]): Promise<void> {
  const rows = raceResults.map((r, i) => [
    String(i + 1),
    r.kind === 'run' ? 'Lomba Lari' : r.kind === 'car' ? 'Balap Mobil' : 'Balap Pesawat',
    r.playerName,
    String(r.score),
    `${r.correct}/${r.total}`,
    `${r.timeSec.toFixed(1)} dtk`,
    new Date(r.finishedAt).toLocaleTimeString('id-ID'),
  ]);
  const body =
    paragraphXml('NILAI MINI-GAME LOMBA — AES CLASS', { bold: true, size: 30, color: '059669', spaceAfter: 80 }) +
    paragraphXml(`Mata Pelajaran: ${cfg.subject} | Tanggal: ${nowStamp()}`, { size: 20, color: '64748B', spaceAfter: 200 }) +
    tableXml(
      ['No', 'Jenis Lomba', 'Nama Siswa', 'Skor', 'Benar', 'Waktu', 'Jam'],
      rows.length ? rows : [['-', 'Belum ada hasil mini-game lomba', '-', '-', '-', '-', '-']],
    );
  await downloadDocx(`Nilai_Lomba_AES_${cfg.subject.replace(/\W+/g, '_')}.docx`, body);
}

export function buildJsonTemplatePrompt(cfg: GameConfig): string {
  return `Buatkan JSON konfigurasi materi & kuis untuk aplikasi belajar 3D AES CLASS dengan format persis seperti di bawah ini.

Mata Pelajaran: ${cfg.subject}
Jenjang: ${cfg.gradeLevel}
Jumlah Gedung: ${cfg.buildings.length}
Jumlah Soal Lomba: ${cfg.questions.length}

Balas HANYA dengan JSON valid tanpa teks tambahan:
${JSON.stringify(cfg, null, 2)}`;
}
