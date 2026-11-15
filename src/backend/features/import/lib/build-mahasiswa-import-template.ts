import ExcelJS from 'exceljs';
import { mahasiswaStatusLabels } from '@shared/constants/mahasiswa-status-labels';

const HEADERS = ['NIM', 'Nama', 'Angkatan', 'Jalur', 'Afirmasi', 'Kebutuhan Khusus', 'Status'];
const TEMPLATE_ROWS = 1000;

export async function buildMahasiswaImportTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Mahasiswa');
  sheet.addRow(HEADERS);
  sheet.addRow(['2310100001', '[Nama Mahasiswa 1]', '2023', 'Reguler', 'N', 'N', 'Aktif']);
  sheet.addRow(['2310100002', '[Nama Mahasiswa 2]', '2023', 'RPL', 'Y', 'N', 'Aktif']);

  const statusLabels = Object.values(mahasiswaStatusLabels);

  for (let row = 2; row <= TEMPLATE_ROWS; row++) {
    sheet.getCell(`D${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Reguler,RPL"'] };
    sheet.getCell(`E${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Y,N"'] };
    sheet.getCell(`F${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Y,N"'] };
    sheet.getCell(`G${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: [`"${statusLabels.join(',')}"`] };
  }

  HEADERS.forEach((_, index) => {
    sheet.getColumn(index + 1).width = 22;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
