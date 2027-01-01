// QUALITY CONTROL'S FILLED PAPERS FOUND IN THE COMPANY'S OWN FILES ON 29-DEC-2026 (REQUIREMENTS §465): the source folder's
// photographs and the audit folder of the owner's Google Drive. Each is of a format that had no record on file. Copied as
// written; a box the paper leaves blank is blank here, and what could not be read for certain is named in the paper's note.
// (data/qcSuppliedOnFile.ts puts them on file.)

export interface QcPaperOnFile {
  /** Its own part of the record's id. */
  key: string;
  documentId: string;
  /** The day the paper is of. */
  date: string;
  /** The company's file it was read from. */
  file: string;
  header?: Record<string, string>;
  lines: Record<string, string | number>[];
  /** What is left for the person, and what could not be read for certain. */
  note: string;
  /** Who checks and signs it, and the requirement it came with, where they are not QC and §465 (F/SYS/18 and 19, §490). */
  forWhom?: string;
  requirement?: string;
}

type Instrument = readonly [
  name: string, idNo: string, make: string, purpose: string, location: string, range: string, leastCount: string, accuracy: string,
  method: string, frequency: string, calibrated: string, nextDue: string, agency: string, report: string,
];

// "Master list of lab equipments.xlsx", F/QC/08 (01 / 01.12.2021): its 64 instruments, line for line.
const INSTRUMENTS: readonly Instrument[] = [
  ["Bursting Strength Tester (PG)", "QC-02/8", "LA", "BS of corrugated box/ Carton", "Corrugation Hall-2", "0 to 6 kg/cm²", "0.1kg/cm²", "±1.5% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/01"],
  ["Bursting Strength Tester", "QC-03 /D-2363-E", "PG-01-FGB PG-02-FGB", "BS of corrugated box/ Carton", "Laboratory", "0 to 8 kg/cm² 0 to 40kg/cm²", "0.1 kg/cm² 0.5 kg/cm²", "±1.5% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/02"],
  ["Compressive Strength Tester", "QC-05", "Tiwac PG-Pre'Con", "CS of corrugated box", "Laboratory", "0 to 1000 kg/cm2", "10kg/cm²", "±1.5% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/03"],
  ["Hot Air Over (Digital)", "QC-06/20050817", "TC-Heatcon Tomer -Heatcon", "For Label/ Shipper box", "Laboratory", "0˚ to 250˚C / 0 to 999min", "1˚C 1 min", "±1.0% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/04"],
  ["Rub Proofness Tester", "QC-07 /785", "Linux", "To check if the varnish or print is able to with stand rubbing.", "Laboratory", "0 to 1000 RPM", "1RPM", "±1.0% of Rdg .,±0.1% of Denomination", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/05"],
  ["Puncture Resistance Tester", "QC-08", "Linux", "To check the puncture resistance of board/ box", "Laboratory", "_", "_", "±0.1% of Denomination (for Weight)", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/06"],
  ["Ring Crush Tester (PG)", "QC-09", "Tiwac India", "To measure edgewise compression of paper", "Laboratory", "0 to 6 kg/cm²", "0.1kg/cm²", "±1.5% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/07"],
  ["Cobb Tester", "QC-10", "Rohit Inst", "It is used to measure the weight of the water absorbed in given time over a given area.", "Laboratory", "100ml (Volume)", "---", "Class \"A\"", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/08"],
  ["Ford Cup B-4 (Flow Cup)", "QC-16", "Ford", "To check the viscosity", "Laboratory", "110ml ,50mm (inner),3.97mm (Orifice)", "--", "±0.05ml, ±0.1mm, ±0.1mm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/09"],
  ["Bursting Strength Tester", "QC-17 GEC-P40/04C", "PG-01:Hi-Tech PG-02:Hi-Tech", "BS of corrugated box/ Carton", "Laboratory", "0 to 7 kg/cm² 0 to 35 kg/cm²", "0.1 kg/cm² 1 kg/cm²", "±1.5% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/10"],
  ["Colour matching cabinet", "QC-26", "Naval Tech", "To match the shade", "Laboratory", "5000K", "-", "±1% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/11"],
  ["Colour matching cabinet", "QC-27", "Naval Tech", "To match the shade", "Gallus M/C Room", "5000K", "-", "±1% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/12"],
  ["Colour matching cabinet", "QC-28", "Naval Tech", "To match the shade", "Flexo/Ako 320 M/c", "6500K", "-", "±1% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/13"],
  ["Digital Weighing Balance", "QC-29 /592", "Pexis /PSJ-10", "GSM of Label/ Carton/ corrugated box", "Laboratory", "200mg .to 600g.", "0.01g", "Class-II", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/14"],
  ["Digital Weighing Balance", "QC/30/2987", "Pexis /PST-II", "To check the weight", "Flexo/Ako 320 M/c", "20gm to 10 kg", "0.001kg", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/15"],
  ["Digital Weighing Balance", "QC-31/4398", "Pexis /PST-II", "To check the weight", "Ako 520 M/c", "20gm to 20 kg", "0.001kg/ 0.002kg", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/16"],
  ["Digital Weighing Balance", "QC-32/G85222808201", "Essae/DS-852G", "To check the weight", "Flexo/Ink Kitchen", "200mg to 600gm", "0.01 g.", "Class-II", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/17"],
  ["Dig .Temp. Gun (Non -Contact IR Thermo Meter)", "QC-33", "Bule Gizmo/BG 42", "To measure the human body temparature", "Laboratory", ".-20°C to 500°C", "0.5˚C", "±2% of Reading", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/18"],
  ["Digital Weighing Balance", "QC-36 / 158", "Q Green", "To check the weight", "Flexo/ Ink Kitchen", "4 g. to 5/8kg", "0.2/0.5 g", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/19"],
  ["Digital Weighing Balance", "QC-37 / 45", "Pexis/PST-II", "To check the weight", "Flexo/ Gallus", "4 g. to 2/5kg", "0.2/0.5 g", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/20"],
  ["Digital Weighing Balance", "QC-38 / 2272", "Pexis/UNIPF-500", "To check the weight", "Nr.Old Komori M/c", "400 g. to 200/500kg", "0.1 kg.", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/21"],
  ["Digital Weighing Balance", "QC -39 306011056", "Wieigur Scale", "To check the weight", "Corrugation Machine", "200mg .to 600g.", "0.01 g.", "Class-II", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/22"],
  ["Digital Weighing Balance", "QC-40 C-01083451", "Accurax /ACS-500", "To check the weight", "Corrugation Godown", "1000 g .to 500kg", "0.05 kg.", "Class-IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/23"],
  ["Digital Weighing Balance", "QC-41 /2277", "Pexis/UNIPF-500", "To check the weight", "lamination M/C", "400g to 200/500kg", "0.1 kg .", "Class-IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/24"],
  ["Digital Weighing Balance", "QC-42 C/1535", "Pexis /PST-II", "To check the weight", "Flexo/ Lombardi Machine", "4 g .to 6kg", "0.1kg.", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/25"],
  ["Steel Scale", "QC-43", "Kristeel Shinwa/401C10", "To measure the size", "Laboratory", "0 to 30cm", "_", "±0.2mm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/26"],
  ["Steel Scale", "QC-44", "Kristeel Shinwa/401E10", "To measure the size", "Laboratory", "0 to 60cm", "_", "±0.2mm (±0.02cm)", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/27"],
  ["Digital Vernier Caliper", "QC-45", "Aerospace", "To measure the size", "Laboratory", "0 to 200mm", "0.01mm", "±0.02mm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/28"],
  ["Dial Thickness Gauge (Analog)", "QC-47/YSZ632", "Mitutoyo/2046S", "To measure the Thickness", "Laboratory", "0 to 10mm", "10 µm (0.01 mm)", "±20 um (±0.02mm)", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/29"],
  ["Dial Thickness Gauge (Analog)", "QC-48/YS654", "Mitutoyo/2046S", "To measure the Thickness", "Laboratory", "0 to 10mm", "10 µm (0.01 mm)", "±20 um (±0.02mm)", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/30"],
  ["Digital Thermo Hygro Meter", "QC-49", "HTC-1", "To measure the temparature", "Flexo/Gallus M/c", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/31"],
  ["Digital Thermo Hygro Meter", "QC-51", "HTC-1", "To measure the temparature", "Ink Kitchen", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/32"],
  ["Digital Thermo Hygro Meter", "QC-52", "HTC-1", "To measure the temparature", "Flexo /Lombardi m/c", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/33"],
  ["Digital Thermo Hygro Meter", "QC-53", "HTC-1", "To measure the temparature", "Flexo /Ako 320 M/c", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/34"],
  ["GSM Cutting Plate", "QC-54", "InHouse", "TO cut the sample", "Laboratory", "20 cm X 20 cm", "---", "±0.05 cm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/35"],
  ["GSM Cutting Plate", "QC-55", "InHouse", "TO cut the sample", "Laboratory", "10 cm X 10 cm", "---", "±0.03 cm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/36"],
  ["GSM Cutting Plate", "QC-56", "InHouse", "TO cut the sample", "Laboratory", "5 cm X 5 cm", "---", "±0.02 cm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/37"],
  ["GSM Cutting Plate", "QC-57", "InHouse", "TO cut the sample", "Laboratory", "2.5 cm X 2.5 cm", "---", "±0.01 cm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/38"],
  ["Std .Weights (1kg .to 20kg)", "QC-58", "---", "To measure the strength of adhesive", "Laboratory", "1 kg, 2 kg, 5 kg, 10 kg, 20 kg", "---", "±0.05% of Denom", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/39"],
  ["Colour matching cabinet", "QC-60", "Naval Tech", "To match the shade", "Flexo/Lombardi M/c", "6500k", "--", "±1% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/40"],
  ["Digital Weighing Balance", "QC-61 /2870", "Pexis /PST-II", "To check the weight", "Flexo/ Packing Dept", "20 g to 10/20 kg.", "0.001/0.002kg.", "Class-III", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/41"],
  ["Analytical Weight Box (S.S)", "QC-62", "MME", "To calibrate the weighing balance", "Laboratory", "20 Pieces", "_", "\"M 1\" Class", "External/ Internal", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/42"],
  ["Std .Weights (S.S)", "QC-63", "MME", "To calibrate the weighing balance", "Laboratory", "500g.,1,2,2 kg.", "_", "\"M 1\" Class", "External/ Internal", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/43"],
  ["Peel Strength Tester(Digital)", "QC-65/4651", "Linux/ PEELMPC", "To measure the strength of adhesive", "Laboratory", "10 kgf", "0.01 kgf", "±0.25% of F.S", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/44"],
  ["Digital Lux Meter", "QC-66/S1135510", "Kusam-Meco/ KM-LUX-99", "To measure the intensity of light", "Laboratory", "0 to 2000/20000Lux", "1Lux/10Lux", "±5% of rdg.", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/45"],
  ["COF Tester", "QC-69", "Presto/PCOF-S03", "To check the frinction", "Laboratory", "0.300kgf", "0.001kgf", "±0.25% of F.S.", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/46"],
  ["Dart Impact Tester", "QC-70", "Presto/PID 350", "To measure the strength", "Laboratory", "--", "--", "± 2.0mm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/47"],
  ["Vecuum Leak Tester (VG)", "QC-71", "PG-Wikai Timer-Selec", "For Leak test", "Pouching Division", "0 to -760 mmhg to 0 to 90 sec", "1 Sec", "±0.1% of F.S.", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/48"],
  ["Heat Seal Tester (PG,TC)", "QC-72", "PG-SMC TC-presto", "For sealing", "Pouching Division", "0 to 300 ⁰C", "1 ⁰C", "±0.50% of F.S.", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/49"],
  ["Digital Weighing Balance", "QC-76/230539", "AccuRatio/AJ603", "To check the weight", "Laboratory", "10g to 600g", "0.001g", "Class-I", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/50"],
  ["Analytical Weight Box", "QC-77", "--", "To calibrate the weighing balance", "Laboratory", "23 Pieces", "--", "\"F1\" class", "External/ Internal", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/51"],
  ["Digital Weighing Balance", "QC-78/4142", "Pexis/PST-II", "To check the weight", "Flexo/ Packing Dept", "20 g to 10/20 kg.", "0.01/0.02 kg", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/52"],
  ["Digital Weighing Balance", "QC-79", "Pexis", "To check the weight", "Pouch Dispatch Area", "20 g. to 5 kg.", "0.1g", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/53"],
  ["Digital Weighing Balance", "QC-80/2267", "Pexis/UNIPF-500", "To check the weight", "Pouch Dispatch Area", "200g to 100/200kg", "0.01/0.02 kg", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/54"],
  ["Digital Weighing Balance", "QC-82/3929", "Pexis/UNIPF-500", "To check the weight", "lamination M/C", "200g to 100/200 kg", "0.01/0.02kg", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/55"],
  ["Paper Moisture Tester (Digital)", "QC-83/2708672", "Benetech/ GM605", "To maeasure the moisture", "Laboratory", "0 to 40% MC", "0.01 %MC", "±1.0% of F.S.", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/56"],
  ["Digital Weighing Balance", "QC-84/4193", "Pexis/UNIPF-500", "To check the weight", "Pouch Dispatch Area", "200g to 100/200 kg", "0.01/0.02kg", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/57"],
  ["Digital Thermo Hygro Meter", "QC-85", "Aptechdeals", "To measure the temparature", "RM Godown", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/58"],
  ["Digital Thermo Hygro Meter", "QC-86", "HTC-1", "To measure the temparature", "Laboratory", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/59"],
  ["Digital Thermo Hygro Meter", "QC-87", "Aptechdeals", "To measure the temparature", "Ako 520 M/C", "0 to 50⁰C & 0 to 100%RH", "0.1 ⁰C & 1% RH", "±1⁰C & ±5% RH", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/60"],
  ["Digital Weighing Balance", "QC-88", "Avex", "To Cheke the weight", "Ink Kitchen", "20 g. to 5 kg.", "0.1kg", "Class -IV", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/61"],
  ["Frod Cup B-4(Flow Cup)", "QC-89/ I.S.3944", "---", "To Cheke the viscosity", "Corrugation Divison", "110ml ,50mm (inner),3.97mm (Orifice)", "--", "±0.05ml, ±0.1mm, ±0.1mm", "External", "Yearly", "2025-09-21", "2026-09-21", "Industrial Solution", "CAL/LPI/GP-25/62"],
  ["Digital Thickness Gauge", "QC-90", "Mitutoyo/547-301", "To measure the Thickness", "Laboratory", "0 to 10mm", "0.01 mm", "±0.02mm", "External", "Yearly", "2026-06-02", "2027-06-01", "", ""],
  ["Optical Densitometer", "QC-91", "Optel / J-5930", "To verify optical density", "Laboratory", "4.00 Max", "", "±0.02", "External", "Yearly", "2026-05-29", "2027-05-28", "", ""],
];

// F-QC-30's page is one table running from 9:00 of 6/9/26 to 12:00 of 7/9/26; a record is a day's readings, 9:00 to 7:00.
const hours = (from: number, viscosities: number[], testedBy: string) =>
  viscosities.map((viscosity, i) => ({ time: `${String((from + i) % 24).padStart(2, "0")}:00`, viscosity, testedBy }));

const batch = (date: string, time: string, viscosity: number, verifiedBy: string) => ({
  date, time, adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity, remark: "", checkedBy: "", verifiedBy,
});

const hotRoom = (date: string, t0830: number, t1230: number, t1630: number, t2030: number, t0030: number, t0430: number) => ({ date, t0830, t1230, t1630, t2030, t0030, t0430 });

const observed = (...observations: string[]) => observations.map((observation) => ({ observation }));

export const QC_PAPERS_ON_FILE: readonly QcPaperOnFile[] = [
  {
    key: "calibration-master-list-2026",
    documentId: "qc-calibration-master-list",
    // (the paper has no date of its own: the last calibration written on it)
    date: "2026-06-02",
    file: "Master list of lab equipments.xlsx",
    lines: INSTRUMENTS.map(([instrumentName, instrumentIdNo, make, purpose, locationOfUse, instrumentRange, leastCount, accuracy, methodOfCalibration, frequency, currentCalibrationDate, nextDueDate, calibrationAgency, reportNumber]) => ({
      instrumentName, instrumentIdNo, make, purpose, locationOfUse, instrumentRange, leastCount, accuracy, methodOfCalibration, frequency,
      initialCalibrationDate: "", currentCalibrationDate, nextDueDate, calibrationAgency, reportNumber, remarks: "",
    })),
    note: "The list has no Date of Initial Calibration and no Remarks; QC-90 and QC-91 have no agency and no report number on it",
  },
  {
    key: "viscosity-2026-09-06",
    documentId: "qc-viscosity",
    date: "2026-09-06",
    file: "WhatsApp Image 2026-09-07 at 2.15.18 PM.jpeg",
    lines: [
      ...hours(9, [19.93, 20.19, 21.08, 20.96, 21.0, 20.89, 19.73, 19.9, 19.2], "Jeni"),
      ...hours(18, [20.12, 20.52, 20.54, 20.16, 19.78, 20.15, 20.89, 20.58, 19.76, 19.87, 19.52, 19.78, 19.16, 19.76], "Singh"),
    ],
    note: "11:00 reads 21.08, over the 20.0 ± 1.0 Sec. of the format, as written",
  },
  {
    key: "viscosity-2026-09-07",
    documentId: "qc-viscosity",
    date: "2026-09-07",
    file: "WhatsApp Image 2026-09-07 at 2.15.18 PM.jpeg",
    lines: hours(9, [19.59, 19.4, 19.63, 20.12], "Jeni"),
    note: "The page was photographed at midday: it holds this day's first four readings only, the later hours are blank",
  },
  {
    key: "adhesive-mixing-2026-09-06",
    documentId: "qc-adhesive-mixing",
    date: "2026-09-06",
    file: "WhatsApp Image 2026-09-07 at 2.15.17 PM.jpeg",
    lines: [
      batch("2026-09-06", "16:30", 19.9, "Jeni"),
      batch("2026-09-06", "21:00", 19.76, "Singh"),
      batch("2026-09-06", "02:50", 19.89, "Singh"),
      batch("2026-09-06", "06:00", 20.15, "Singh"),
      batch("2026-09-07", "11:20", 20.12, "Jeni"),
    ],
    note: "Checked by is blank on the page; the first time is written 4:30, the afternoon",
  },
  {
    key: "hot-room-2026-09-05",
    documentId: "qc-temperature",
    // (one page of the register, 21-08-26 to 5-9-26: filed under its last day)
    date: "2026-09-05",
    file: "WhatsApp Image 2026-09-07 at 2.15.19 PM (1).jpeg",
    lines: [
      hotRoom("2026-08-21", 45, 45, 46, 44, 45, 46),
      hotRoom("2026-08-22", 44, 44, 45, 46, 44, 45),
      hotRoom("2026-08-23", 46, 44, 46, 45, 45, 44),
      hotRoom("2026-08-24", 45, 46, 44, 46, 44, 46),
      hotRoom("2026-08-25", 44, 46, 45, 44, 45, 44),
      hotRoom("2026-08-26", 45, 46, 44, 45, 44, 46),
      hotRoom("2026-08-27", 44, 46, 44, 46, 45, 44),
      hotRoom("2026-08-29", 44, 45, 44, 46, 44, 45),
      hotRoom("2026-08-30", 45, 46, 45, 44, 46, 44),
      hotRoom("2026-08-31", 44, 45, 44, 46, 45, 46),
      hotRoom("2026-09-01", 45, 44, 46, 44, 46, 44),
      hotRoom("2026-09-02", 44, 46, 45, 45, 44, 45),
      hotRoom("2026-09-05", 46, 45, 44, 46, 45, 46),
    ],
    note: "The page has no signs beside its readings, and no lines for 28-08, 03-09 and 04-09",
  },
  {
    key: "slitting-2026-02-28",
    documentId: "qc-inspection-slitting",
    date: "2026-02-28",
    file: "F-QC -35.jpg",
    header: {
      fgCode: "5703", poNumber: "81857", shift: "28-02-2026 / 1st", motherRoll: "1", substrate: "L1 = 25 mic Matt BOPP + 12 mic MetPET",
      lotStatus: "ACCEPTED", deviationReason: "", inspectedBy: "Pooja.P", approvedBy: "",
    },
    lines: observed("L1 = 0.267 kg", "Pass", "460 mm"),
    note: "The slitted roll width is read as 460 mm: please check it against the paper. Approved By is blank on it",
  },
  {
    key: "pouching-2025-04-30",
    documentId: "qc-inspection-pouching",
    date: "2025-04-30",
    file: "F-QC-37.jpg",
    header: {
      fgCode: "2582", poNumber: "67747", customerName: "V P Bedekar", jobName: "Satwik Upvas Bhajani 200gm", shift: "30-04-2025 / 1st",
      substrate: "12 mic PET + 60 mic Nat LDPE", lotStatus: "ACCEPTED", deviationReason: "", inspectedBy: "Harsh", approvedBy: "",
    },
    lines: observed("191", "127", "10", "-", "-", "75", "-", "77.2", "4.14", "CenterSeal", "PASS"),
    note: "The weight of the pouch is read as 4.14: please check it against the paper. The paper has the QA Manager's signature; Approved By is left for the QA Manager",
  },
];
