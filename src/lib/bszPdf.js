import { jsPDF } from 'jspdf';
import { fmtDate, fmtDateTime, rp, waToInternational } from './constants';

export async function compressProofFile(file) {
  if (!file) return { fileName: '', dataUrl: '' };
  if (file.type === 'application/pdf') {
    if (file.size > 300 * 1024) {
      throw new Error('File PDF maksimal 300 KB. Untuk struk foto, gunakan format JPG/PNG agar otomatis dikompresi.');
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
      reader.readAsDataURL(file);
    });
    return { fileName: file.name.slice(0, 150), dataUrl };
  }

  // Compress image via HTML5 Canvas so it fits comfortably in Firestore document limits
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      el.src = imgUrl;
    });

    const maxDim = 960;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.72;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 360000 && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > 420000) {
      throw new Error('Ukuran gambar masih terlalu besar setelah kompresi. Mohon unggah foto yang lebih kecil.');
    }

    return { fileName: file.name.slice(0, 150), dataUrl };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function downloadBszPdf(donation) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  const pageW = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PANZISWIL BABEL', 12, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('YAKESMA — Wilayah Kepulauan Bangka Belitung', 12, 18);
  doc.text('Bukti Setor Zakat, Infak, Sedekah & Wakaf (BSZ)', 12, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(donation.bszNumber || 'BSZ-TERVERIFIKASI', pageW - 12, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Reg: ${donation.regNo}`, pageW - 12, 19, { align: 'right' });

  // Donor info block
  doc.setTextColor(15, 23, 42);
  let y = 37;
  const infoRows = [
    ['Diterima Dari', `${donation.donorName} (${donation.donorCategory})`],
    ['No. WhatsApp', donation.donorWa || '-'],
    ['NPWP', donation.donorNpwp || '-'],
    ['Tanggal Donasi', `${fmtDate(donation.donationDate)}${donation.transferTime ? ' · ' + donation.transferTime : ''}`],
    ['Metode & Tujuan', `${donation.paymentMethod === 'Cash' ? 'Tunai (Cash)' : 'Transfer'} — ${donation.destinationAccount}`],
    ['Relawan / Wilayah', `${donation.amilName} (${donation.amilId}) · Proda ${donation.proda}`],
  ];

  doc.setFontSize(8.5);
  for (const [label, val] of infoRows) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label, 12, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(String(val), pageW - 58);
    doc.text(wrapped, 46, y);
    y += Math.max(5.5, wrapped.length * 4.5);
  }

  // Table header
  y += 3;
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y - 4, pageW - 24, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Jenis Akad & Program', 14, y + 0.5);
  doc.text('Nominal', pageW - 14, y + 0.5, { align: 'right' });
  y += 7;

  // Table items
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  for (const item of donation.items || []) {
    const title = `${item.akad} (${item.program})`;
    const sub = item.note ? `Catatan: ${item.note}` : item.segment;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(title, 14, y);
    doc.text(rp(item.amount), pageW - 14, y, { align: 'right' });
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(doc.splitTextToSize(sub, pageW - 60), 14, y);
    doc.setTextColor(15, 23, 42);
    y += 5;
    doc.setDrawColor(226, 232, 240);
    doc.line(12, y - 2, pageW - 12, y - 2);
    y += 1.5;
  }

  // Total box
  y += 1;
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(12, y - 4, pageW - 24, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(4, 120, 87);
  doc.text('TOTAL DONASI TERVERIFIKASI', 15, y + 2);
  doc.text(rp(donation.totalAmount), pageW - 15, y + 2, { align: 'right' });
  y += 14;

  // Verification metadata
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Status: SAH (Terverifikasi oleh ${donation.verifiedByName || 'Admin Keuangan'})`, 12, y);
  y += 4.5;
  doc.text(`Waktu Verifikasi: ${fmtDateTime(donation.verifiedAt)}`, 12, y);
  y += 9;

  // Doa box
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(12, y - 3, pageW - 24, 18, 2, 2, 'S');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(4, 120, 87);
  const doa = '"Semoga Allah memberikan pahala atas apa yang telah engkau berikan, menjadikannya berkah atas harta yang tersisa, dan menjadikannya pembersih bagimu."';
  doc.text(doc.splitTextToSize(doa, pageW - 30), pageW / 2, y + 2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('Dokumen ini diterbitkan secara elektronik oleh Panziswil Babel (YAKESMA Kepulauan Bangka Belitung).', pageW / 2, 200, { align: 'center' });

  const safeName = (donation.bszNumber || donation.regNo || 'BSZ').replace(/[^\w-]+/g, '_');
  doc.save(`${safeName}.pdf`);
}

export function buildWhatsAppBszLink(donation) {
  const phone = waToInternational(donation.donorWa);
  const itemLines = (donation.items || [])
    .map((i) => `- ${i.akad} (${i.program}): ${rp(i.amount)}${i.note ? ` [${i.note}]` : ''}`)
    .join('\n');

  const msg = [
    `Assalamu'alaikum Bapak/Ibu *${donation.donorName}*,`,
    '',
    `Alhamdulillah, donasi ZISWAF Anda melalui *Panziswil Babel (YAKESMA Bangka Belitung)* telah *TERVERIFIKASI (SAH)*:`,
    '',
    `No. BSZ: *${donation.bszNumber || '-'}*`,
    `No. Registrasi: ${donation.regNo}`,
    `Tanggal: ${fmtDate(donation.donationDate)}`,
    `Metode: ${donation.paymentMethod === 'Cash' ? 'Tunai (Cash)' : 'Transfer'} (${donation.destinationAccount})`,
    '',
    '*Rincian Akad:*',
    itemLines,
    `*Total: ${rp(donation.totalAmount)}*`,
    '',
    `Relawan Amil: ${donation.amilName} (Proda ${donation.proda})`,
    '',
    '_Semoga Allah memberikan pahala atas apa yang telah engkau berikan, menjadikannya berkah, dan menjadikannya pembersih harta. Aamiin._',
  ].join('\n');

  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(msg)}`;
}
