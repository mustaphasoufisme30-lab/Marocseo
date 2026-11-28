import { jsPDF } from 'jspdf';
import type {
  AuditReport,
  GscLiveAnalytics,
  SimulatedGscProperty,
} from '../types/audit';
import { buildPdfReportModel } from './auditEngine';

export function downloadAuditPdfReport(
  report: AuditReport,
  connectedProperty: SimulatedGscProperty | null,
  liveGscAnalytics?: GscLiveAnalytics | null,
): string {
  const model = buildPdfReportModel(report, connectedProperty, liveGscAnalytics);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const marginX = 16;
  const pageWidth = 210;
  const contentWidth = pageWidth - marginX * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 278) {
      doc.addPage();
      y = 18;
    }
  };

  // Header band
  doc.setFillColor(6, 78, 59); // deep emerald
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MarocSEO Audit', marginX, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(model.title, marginX, 20);
  doc.setFontSize(8.5);
  doc.text(`${model.subtitle}  |  Généré le ${model.generatedDate}`, marginX, 26);

  y = 42;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text(model.gscStatusLine, marginX, y);
  y += 8;

  // Section 1: Synthèse des indicateurs
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Synthèse de l’audit e-commerce', marginX, y);
  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const colW = contentWidth / 3;
  model.overallMetrics.forEach((metric, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = marginX + col * colW;
    const cardY = y + row * 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(metric.label, x, cardY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(metric.value, x, cardY + 6);
  });

  y += 38;

  // Section 2: Points SEO E-commerce
  ensureSpace(45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Diagnostic SEO E-commerce Maroc', marginX, y);
  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  model.seoHighlights.forEach((item) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(`[${item.severity}] ${item.title}`, contentWidth);
    doc.text(titleLines, marginX, y);
    y += titleLines.length * 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const detailLines = doc.splitTextToSize(item.detail, contentWidth);
    doc.text(detailLines, marginX, y);
    y += detailLines.length * 4 + 3.5;
  });

  y += 4;

  // Section 3: Core Web Vitals
  ensureSpace(46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Vitesse (PageSpeed) & Core Web Vitals', marginX, y);
  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Indicateur', marginX, y);
  doc.text('Mobile (4G Maroc)', marginX + 108, y);
  doc.text('Desktop', marginX + 150, y);
  y += 5;

  model.vitalsSummary.forEach((row) => {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(row.metric, marginX, y);
    doc.text(row.mobile, marginX + 108, y);
    doc.text(row.desktop, marginX + 150, y);
    y += 6;
  });

  y += 6;

  // Section 4: Top Queries Search Console
  ensureSpace(48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Principales requêtes Search Console (28 jours)', marginX, y);
  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Requête', marginX, y);
  doc.text('Clics', marginX + 106, y);
  doc.text('Impressions', marginX + 126, y);
  doc.text('CTR', marginX + 152, y);
  doc.text('Pos.', marginX + 170, y);
  y += 5;

  model.topQueries.forEach((row) => {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const truncated = row.query.length > 48 ? `${row.query.slice(0, 45)}...` : row.query;
    doc.text(truncated, marginX, y);
    doc.text(row.clicks, marginX + 106, y);
    doc.text(row.impressions, marginX + 126, y);
    doc.text(row.ctr, marginX + 152, y);
    doc.text(row.position, marginX + 170, y);
    y += 6;
  });

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('MarocSEO Audit — Rapport généré localement pour évaluation SEO e-commerce Maroc.', marginX, 288);

  doc.save(model.fileName);
  return model.fileName;
}
