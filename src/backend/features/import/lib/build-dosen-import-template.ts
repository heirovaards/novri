import ExcelJS from 'exceljs';

const HEADERS = ['NIDN', 'Nama', 'Pendidikan Terakhir', 'Jabatan Fungsional', 'DTPR pada TS', 'Jabatan Struktural'];
const TEMPLATE_ROWS = 1000;

export async function buildDosenImportTemplate(jabatanStrukturalLabels: string[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Dosen');
  sheet.addRow(HEADERS);
  sheet.addRow(['198001012010121001', '[Nama Dosen 1]', 'S3', 'Lektor', 'Y', '']);
  sheet.addRow(['198002022010122002', '[Nama Dosen 2]', 'S2', 'Asisten Ahli', 'N', '']);

  for (let row = 2; row <= TEMPLATE_ROWS; row++) {
    sheet.getCell(`C${row}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"S1,S2,S3,Sp-1,Sp-2,Profesi"'] };
    sheet.getCell(`D${row}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Tenaga Pengajar,Asisten Ahli,Lektor,Lektor Kepala,Guru Besar"'] };
    sheet.getCell(`E${row}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Y,N"'] };
    if (jabatanStrukturalLabels.length > 0) {
      sheet.getCell(`F${row}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${jabatanStrukturalLabels.join(',')}"`] };
    }
  }

  HEADERS.forEach((_, index) => {
    sheet.getColumn(index + 1).width = 24;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
