const STATUS_NOTIFIER_ITEM_PATTERN =
  /:[0-9.]+\/StatusNotifierItem|org\.freedesktop\.StatusNotifierItem-[^'\]]+/g;

export function parseStatusNotifierItems(output) {
  return output.match(STATUS_NOTIFIER_ITEM_PATTERN) ?? [];
}

export function parseStatusNotifierMenuPath(output) {
  const match = /<\s*objectpath\s+'([^']+)'\s*>/.exec(output);
  if (match === null || match[1] === '/') {
    return null;
  }
  return match[1];
}

export function findMenuItemIdByLabel(layoutOutput, label) {
  const itemPattern = /\(\s*(\d+)\s*,\s*\{([^{}]*)\}/g;
  let match = itemPattern.exec(layoutOutput);
  while (match !== null) {
    const id = Number(match[1]);
    const properties = match[2];
    const labelMatch = /['"]?label['"]?\s*:\s*<\s*'((?:[^'\\]|\\.)*)'\s*>/.exec(properties);
    if (labelMatch !== null) {
      const itemLabel = labelMatch[1]
        .replace(/\\(.)/g, '$1')
        .replace(/^[_&]+/, '')
        .trim();
      if (itemLabel === label) {
        return id;
      }
    }
    match = itemPattern.exec(layoutOutput);
  }
  return null;
}

export function formatPrerequisiteFailure(problems) {
  return `Missing smoke prerequisites:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`;
}

export function formatSmokeSummary({ ran, skipped, limitations }) {
  const lines = [`Smoke summary: ${String(ran.length)} ran, ${String(skipped.length)} skipped.`];
  for (const check of ran) {
    lines.push(`  ran: ${check}`);
  }
  if (skipped.length === 0) {
    lines.push('  skipped: none (required checks never skip)');
  } else {
    for (const check of skipped) {
      lines.push(`  SKIPPED: ${check}`);
    }
  }
  if (limitations.length > 0) {
    lines.push('Known limitations (not covered by this smoke check):');
    for (const limitation of limitations) {
      lines.push(`  - ${limitation}`);
    }
  }
  return lines.join('\n');
}
