import type { Language, StaffSetup } from '@credo/shared';
import { writeWorkbook } from './importFile';
import { templateSheets } from './importSheet';
import { saveAs } from './saveAs';

/** Hands the person the Excel template for adding staff, made from what the company keeps and in the language shown: the import page and the empty list both call it. */
export async function saveStaffTemplate(setup: StaffSetup, language: Language) {
  saveAs(await writeWorkbook(templateSheets(setup, language)), `staff-${language}.xlsx`);
}
