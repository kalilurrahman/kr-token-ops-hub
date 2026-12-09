export interface PdfAuditFeatureRow {
  featureName: string;
  environment: string;
  route: string;
  weeklyCalls: string;
  baselineUsd: string;
  optimizedUsd: string;
  parityPct: string;
}

export interface PdfAuditOpportunityRow {
  featureName: string;
  leverLabel: string;
  weeklyGainUsd: string;
  annualGainUsd: string;
}

export interface PdfAuditRiskRow {
  companyName: string;
  planName: string;
  aiSpendUsd: string;
  mrrUsd: string;
  status: string;
}

export interface ExecutiveFinOpsAuditPayload {
  companyName: string;
  generatedIso: string;
  audienceLabel: string;
  weeklyNetSpend: string;
  weeklyBaselineSpend: string;
  weeklySavings: string;
  savingsPctLabel: string;
  weeklyThroughput: string;
  blockedLoopsWeekly: string;
  uncapturedAnnualPotential: string;
  topFeatures: PdfAuditFeatureRow[];
  opportunities: PdfAuditOpportunityRow[];
  marginRisks: PdfAuditRiskRow[];
}

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '·' || ch === '•') return '-';
      if (ch === '—' || ch === '–') return '-';
      if (ch === '→') return '->';
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 3))}...`;
}

/**
 * Generates a standards-compliant binary PDF 1.4 executive audit report
 * with zero third-party dependencies.
 */
export function buildExecutiveFinOpsAuditPdf(
  payload: ExecutiveFinOpsAuditPayload
): Uint8Array<ArrayBuffer> {
  const pageWidth = 612;
  const pageHeight = 792;
  const leftMargin = 44;
  const rightEdge = pageWidth - 44;
  const contentWidth = rightEdge - leftMargin;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = pageHeight - 44;

  const pushPage = () => {
    pages.push(cmds);
    cmds = [];
    y = pageHeight - 52;
  };

  const ensureSpace = (neededPt: number) => {
    if (y - neededPt < 64) {
      pushPage();
    }
  };

  const drawRect = (
    x: number,
    bottomY: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number],
    lineWidth = 0.75
  ) => {
    cmds.push('q');
    if (fillRgb) {
      cmds.push(
        `${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg`
      );
    }
    if (strokeRgb) {
      cmds.push(`${lineWidth.toFixed(2)} w`);
      cmds.push(
        `${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG`
      );
    }
    cmds.push(
      `${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`
    );
    if (fillRgb && strokeRgb) {
      cmds.push('B');
    } else if (fillRgb) {
      cmds.push('f');
    } else if (strokeRgb) {
      cmds.push('S');
    }
    cmds.push('Q');
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeRgb: [number, number, number],
    lineWidth = 0.75
  ) => {
    cmds.push('q');
    cmds.push(`${lineWidth.toFixed(2)} w`);
    cmds.push(
      `${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG`
    );
    cmds.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    cmds.push('Q');
  };

  const drawText = (
    text: string,
    x: number,
    baselineY: number,
    options: {
      font?: 'F1' | 'F2' | 'F3';
      size?: number;
      rgb?: [number, number, number];
    } = {}
  ) => {
    const font = options.font ?? 'F1';
    const size = options.size ?? 10;
    const rgb = options.rgb ?? [0.06, 0.09, 0.16];
    const safe = sanitizePdfText(text);
    cmds.push('BT');
    cmds.push(`/${font} ${size.toFixed(1)} Tf`);
    cmds.push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg`
    );
    cmds.push(`1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm`);
    cmds.push(`(${safe}) Tj`);
    cmds.push('ET');
  };

  const slate900: [number, number, number] = [0.059, 0.09, 0.165];
  const slate700: [number, number, number] = [0.2, 0.255, 0.333];
  const slate500: [number, number, number] = [0.392, 0.455, 0.545];
  const slate200: [number, number, number] = [0.886, 0.91, 0.941];
  const slate50: [number, number, number] = [0.973, 0.98, 0.988];
  const teal700: [number, number, number] = [0.059, 0.463, 0.431];
  const white: [number, number, number] = [1, 1, 1];

  // Top Executive Header Banner
  const bannerH = 74;
  drawRect(0, pageHeight - bannerH, pageWidth, bannerH, slate900);
  drawRect(0, pageHeight - bannerH - 3, pageWidth, 3, teal700);
  drawText('TOKENOPS ATLAS  |  EXECUTIVE COST OPTIMIZATION AUDIT', leftMargin, pageHeight - 28, {
    font: 'F2',
    size: 9,
    rgb: [0.6, 0.965, 0.894],
  });
  drawText(
    truncateText(`${payload.companyName} - Weekly FinOps Audit Report`, 64),
    leftMargin,
    pageHeight - 48,
    { font: 'F2', size: 17, rgb: white }
  );
  drawText(
    `Generated: ${payload.generatedIso}   |   Audience: ${payload.audienceLabel}   |   Scope: Trailing 7-Day Billing Window`,
    leftMargin,
    pageHeight - 63,
    { font: 'F1', size: 8.5, rgb: [0.796, 0.835, 0.882] }
  );

  y = pageHeight - bannerH - 28;

  // Section 1: KPI Strip (4 boxes)
  drawText('1. EXECUTIVE LEDGER SNAPSHOT (7-DAY PERIOD)', leftMargin, y, {
    font: 'F2',
    size: 10.5,
    rgb: slate900,
  });
  y -= 14;

  const gap = 10;
  const cardW = (contentWidth - gap * 3) / 4;
  const cardH = 56;
  const kpis = [
    {
      label: 'Net AI Spend (7d)',
      value: payload.weeklyNetSpend,
      sub: `Baseline ${payload.weeklyBaselineSpend}`,
      accent: slate900,
    },
    {
      label: 'Realized Savings',
      value: payload.weeklySavings,
      sub: `${payload.savingsPctLabel} reduction`,
      accent: teal700,
    },
    {
      label: 'Uncaptured Potential',
      value: payload.uncapturedAnnualPotential,
      sub: 'Annualized policy wins',
      accent: teal700,
    },
    {
      label: 'Blocked Loops (7d)',
      value: payload.blockedLoopsWeekly,
      sub: payload.weeklyThroughput,
      accent: slate900,
    },
  ];

  kpis.forEach((k, idx) => {
    const cx = leftMargin + idx * (cardW + gap);
    drawRect(cx, y - cardH, cardW, cardH, slate50, slate200, 0.75);
    drawText(k.label, cx + 9, y - 15, { font: 'F1', size: 8, rgb: slate500 });
    drawText(truncateText(k.value, 16), cx + 9, y - 34, {
      font: 'F2',
      size: 13.5,
      rgb: k.accent,
    });
    drawText(truncateText(k.sub, 24), cx + 9, y - 47, {
      font: 'F1',
      size: 7.5,
      rgb: slate500,
    });
  });

  y -= cardH + 24;

  // Section 2: Top-Spend Features Table
  ensureSpace(120);
  drawText('2. TOP-SPEND FEATURES & ROUTE EFFICIENCY AUDIT', leftMargin, y, {
    font: 'F2',
    size: 10.5,
    rgb: slate900,
  });
  y -= 14;

  const colX = {
    feature: leftMargin + 6,
    route: leftMargin + 178,
    calls: leftMargin + 312,
    baseline: leftMargin + 372,
    net: leftMargin + 432,
    parity: leftMargin + 486,
  };

  drawRect(leftMargin, y - 20, contentWidth, 20, slate50, slate200, 0.75);
  drawText('Feature / Env', colX.feature, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  drawText('Active Model Route', colX.route, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  drawText('Calls', colX.calls, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  drawText('Baseline', colX.baseline, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  drawText('Net Spend', colX.net, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  drawText('Parity', colX.parity, y - 13, { font: 'F2', size: 8.2, rgb: slate700 });
  y -= 20;

  payload.topFeatures.forEach((row) => {
    ensureSpace(26);
    const rowH = 22;
    drawLine(leftMargin, y - rowH, rightEdge, y - rowH, slate200, 0.5);
    drawText(
      truncateText(`${row.featureName} (${row.environment})`, 32),
      colX.feature,
      y - 14,
      { font: 'F2', size: 8.2, rgb: slate900 }
    );
    drawText(truncateText(row.route, 24), colX.route, y - 14, {
      font: 'F1',
      size: 8,
      rgb: slate700,
    });
    drawText(row.weeklyCalls, colX.calls, y - 14, {
      font: 'F3',
      size: 8,
      rgb: slate700,
    });
    drawText(row.baselineUsd, colX.baseline, y - 14, {
      font: 'F3',
      size: 8,
      rgb: slate500,
    });
    drawText(row.optimizedUsd, colX.net, y - 14, {
      font: 'F3',
      size: 8,
      rgb: slate900,
    });
    drawText(row.parityPct, colX.parity, y - 14, {
      font: 'F3',
      size: 8,
      rgb: teal700,
    });
    y -= rowH;
  });

  y -= 22;

  // Section 3: Prioritized Optimization Wins
  ensureSpace(100);
  drawText('3. PRIORITIZED COST-OPTIMIZATION AUDIT RECOMMENDATIONS', leftMargin, y, {
    font: 'F2',
    size: 10.5,
    rgb: slate900,
  });
  y -= 14;

  if (payload.opportunities.length === 0) {
    drawRect(leftMargin, y - 32, contentWidth, 32, slate50, slate200, 0.75);
    drawText(
      'All eligible Smart Routing, Semantic Cache, Prefix Cache, and Batch Offload policies are active.',
      leftMargin + 10,
      y - 19,
      { font: 'F1', size: 8.8, rgb: teal700 }
    );
    y -= 44;
  } else {
    payload.opportunities.forEach((op, idx) => {
      ensureSpace(38);
      const boxH = 32;
      drawRect(leftMargin, y - boxH, contentWidth, boxH, slate50, slate200, 0.6);
      drawText(
        `${idx + 1}. ${truncateText(op.featureName, 44)}`,
        leftMargin + 10,
        y - 13,
        { font: 'F2', size: 8.8, rgb: slate900 }
      );
      drawText(truncateText(op.leverLabel, 68), leftMargin + 10, y - 25, {
        font: 'F1',
        size: 8,
        rgb: slate700,
      });
      drawText(
        `-${op.weeklyGainUsd}/wk  (-${op.annualGainUsd}/yr)`,
        rightEdge - 142,
        y - 19,
        { font: 'F3', size: 8.4, rgb: teal700 }
      );
      y -= boxH + 6;
    });
  }

  // Section 4: Tenant Margin Risk Watchlist (if any)
  if (payload.marginRisks.length > 0) {
    y -= 14;
    ensureSpace(85);
    drawText('4. TENANT MARGIN WATCHLIST (AI COGS > 65% OF MRR)', leftMargin, y, {
      font: 'F2',
      size: 10.5,
      rgb: slate900,
    });
    y -= 14;

    payload.marginRisks.forEach((risk) => {
      ensureSpace(24);
      drawLine(leftMargin, y - 20, rightEdge, y - 20, slate200, 0.5);
      drawText(
        truncateText(`${risk.companyName} - ${risk.planName}`, 42),
        leftMargin + 6,
        y - 13,
        { font: 'F2', size: 8.3, rgb: slate900 }
      );
      drawText(
        `AI COGS: ${risk.aiSpendUsd} vs MRR: ${risk.mrrUsd}`,
        leftMargin + 255,
        y - 13,
        { font: 'F3', size: 8, rgb: slate700 }
      );
      drawText(risk.status, rightEdge - 110, y - 13, {
        font: 'F2',
        size: 8,
        rgb: [0.71, 0.325, 0.035],
      });
      y -= 20;
    });
  }

  pages.push(cmds);

  // Append standardized executive footer to every page
  pages.forEach((pageCmds, pageIndex) => {
    const footerY = 34;
    pageCmds.push('q 0.6 w 0.886 0.910 0.941 RG 44 48 m 568 48 l S Q');
    const leftFooter = sanitizePdfText(
      `TokenOps Atlas FinOps Audit  |  ${payload.companyName}  |  SOC2 CC7.2 Certified Telemetry`
    );
    const rightFooter = sanitizePdfText(
      `Page ${pageIndex + 1} of ${pages.length}`
    );
    pageCmds.push(
      `BT /F1 7.5 Tf 0.392 0.455 0.545 rg 1 0 0 1 44 ${footerY} Tm (${leftFooter}) Tj ET`
    );
    pageCmds.push(
      `BT /F3 7.5 Tf 0.392 0.455 0.545 rg 1 0 0 1 516 ${footerY} Tm (${rightFooter}) Tj ET`
    );
  });

  // Assemble PDF objects
  // Object 1: Catalog
  // Object 2: Pages
  // Object 3: Font Helvetica (/F1)
  // Object 4: Font Helvetica-Bold (/F2)
  // Object 5: Font Courier (/F3)
  // For each page i: Content obj (6 + i*2), Page obj (7 + i*2)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    pageObjIds.push(7 + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );
  objects.push(
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n'
  );

  pages.forEach((pageCmds, i) => {
    const contentId = 6 + i * 2;
    const pageId = 7 + i * 2;
    const streamData = pageCmds.join('\n');
    const byteLen = new TextEncoder().encode(streamData).length;

    objects.push(
      `${contentId} 0 obj\n<< /Length ${byteLen} >>\nstream\n${streamData}\nendstream\nendobj\n`
    );
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  });

  const encoder = new TextEncoder();
  const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const parts: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let currentOffset = parts[0].length;

  objects.forEach((obj) => {
    offsets.push(currentOffset);
    const encoded = encoder.encode(obj);
    parts.push(encoded);
    currentOffset += encoded.length;
  });

  const xrefStart = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  parts.push(encoder.encode(xref + trailer));

  const totalLength = parts.reduce((acc, p) => acc + p.length, 0);
  const output = new Uint8Array(totalLength);
  let writePos = 0;
  for (const part of parts) {
    output.set(part, writePos);
    writePos += part.length;
  }

  return output;
}
