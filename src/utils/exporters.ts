import { WHISPER_PRESETS } from '../constants/presets';
import type { ExportOptions, TranscriptRecord, TranscriptSegment } from '../types';
import {
  formatDateId,
  formatDurationHuman,
  formatSrtTime,
  formatTimestamp,
  formatVttTime,
  sanitizeFileName,
} from './format';

function resolveSpeaker(record: TranscriptRecord, speakerId: string): string {
  return record.speakerNames[speakerId]?.trim() || speakerId || 'Speaker 0';
}

function getModeLabel(record: TranscriptRecord): string {
  if (record.mode === 'gemini-free') {
    return 'Gemini Transcribe 1 (Cloud Free Tier)';
  }
  const preset = record.whisperPreset ? WHISPER_PRESETS[record.whisperPreset] : WHISPER_PRESETS.dolphin;
  return `Whisper Lokal (${preset.name} • ${preset.tagline})`;
}

export function buildTxtContent(record: TranscriptRecord, options: ExportOptions): string {
  const lines: string[] = [];
  lines.push(record.title.toUpperCase());
  lines.push('='.repeat(Math.min(64, Math.max(24, record.title.length))));
  lines.push(`Tanggal  : ${formatDateId(record.createdAt)}`);
  lines.push(`Durasi   : ${formatDurationHuman(record.durationSec)}`);
  lines.push(`Mesin    : ${getModeLabel(record)}`);
  lines.push(`File     : ${record.fileName}`);
  lines.push('');

  for (const seg of record.segments) {
    const parts: string[] = [];
    if (options.includeTimestamps) {
      parts.push(`[${formatTimestamp(seg.start)}]`);
    }
    if (options.includeSpeakers) {
      parts.push(`${resolveSpeaker(record, seg.speakerId)}:`);
    }
    const prefix = parts.length > 0 ? `${parts.join(' ')} ` : '';
    lines.push(`${prefix}${seg.text.trim()}`);
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

interface SubtitleCue {
  start: number;
  end: number;
  speaker?: string;
  text: string;
}

/**
 * Splits long journalistic paragraphs into readable subtitle cues (~12–16 words / max ~6 seconds)
 * using word-level timings when available, or proportional interpolation otherwise.
 */
function buildSubtitleCues(record: TranscriptRecord, includeSpeakers: boolean): SubtitleCue[] {
  const cues: SubtitleCue[] = [];

  for (const seg of record.segments) {
    const speaker = includeSpeakers ? resolveSpeaker(record, seg.speakerId) : undefined;
    const words = seg.words && seg.words.length > 0 ? seg.words : null;

    if (words) {
      let bucketText: string[] = [];
      let bucketStart = words[0].start;
      let bucketEnd = words[0].end;

      for (const w of words) {
        const nextDuration = w.end - bucketStart;
        if (bucketText.length >= 12 || (bucketText.length >= 6 && nextDuration > 5.5)) {
          cues.push({
            start: bucketStart,
            end: Math.max(bucketEnd, bucketStart + 0.4),
            speaker,
            text: bucketText.join(' ').trim(),
          });
          bucketText = [];
          bucketStart = w.start;
        }
        bucketText.push(w.text.trim());
        bucketEnd = w.end;
      }

      if (bucketText.length > 0) {
        cues.push({
          start: bucketStart,
          end: Math.max(bucketEnd, bucketStart + 0.5),
          speaker,
          text: bucketText.join(' ').trim(),
        });
      }
    } else {
      cues.push(...splitSegmentProportionally(seg, speaker));
    }
  }

  return cues;
}

function splitSegmentProportionally(seg: TranscriptSegment, speaker?: string): SubtitleCue[] {
  const tokens = seg.text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const maxWordsPerCue = 13;
  const totalChunks = Math.max(1, Math.ceil(tokens.length / maxWordsPerCue));
  const segDur = Math.max(0.8, seg.end - seg.start);
  const chunkDur = segDur / totalChunks;

  const out: SubtitleCue[] = [];
  for (let i = 0; i < totalChunks; i++) {
    const slice = tokens.slice(i * maxWordsPerCue, (i + 1) * maxWordsPerCue);
    out.push({
      start: seg.start + i * chunkDur,
      end: seg.start + (i + 1) * chunkDur,
      speaker,
      text: slice.join(' '),
    });
  }
  return out;
}

export function buildSrtContent(record: TranscriptRecord, includeSpeakers = true): string {
  const cues = buildSubtitleCues(record, includeSpeakers);
  return (
    cues
      .map((cue, idx) => {
        const line = cue.speaker ? `[${cue.speaker}] ${cue.text}` : cue.text;
        return `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${line}`;
      })
      .join('\n\n') + '\n'
  );
}

export function buildVttContent(record: TranscriptRecord, includeSpeakers = true): string {
  const cues = buildSubtitleCues(record, includeSpeakers);
  const body = cues
    .map((cue, idx) => {
      const line = cue.speaker ? `<v ${cue.speaker}>${cue.text}` : cue.text;
      return `${idx + 1}\n${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${line}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}\n`;
}

export async function buildDocxBlob(
  record: TranscriptRecord,
  options: ExportOptions
): Promise<Blob> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const metaRows = [
    ['Sumber Rekaman', record.fileName],
    ['Tanggal Transkrip', formatDateId(record.createdAt)],
    ['Durasi', formatDurationHuman(record.durationSec)],
    ['Mesin Transkripsi', getModeLabel(record)],
  ].map(
    ([label, value]) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
            children: [
              new Paragraph({
                children: [new TextRun({ text: label, bold: true, size: 20, color: '334155' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                children: [new TextRun({ text: value, size: 20, color: '0F172A' })],
              }),
            ],
          }),
        ],
      })
  );

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: metaRows,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' },
    },
  });

  const segmentParagraphs: InstanceType<typeof Paragraph>[] = [];
  for (const seg of record.segments) {
    const headerRuns: InstanceType<typeof TextRun>[] = [];
    if (options.includeSpeakers) {
      headerRuns.push(
        new TextRun({
          text: resolveSpeaker(record, seg.speakerId),
          bold: true,
          size: 22,
          color: '1D4ED8',
        })
      );
    }
    if (options.includeTimestamps) {
      headerRuns.push(
        new TextRun({
          text: `${options.includeSpeakers ? '  ' : ''}[${formatTimestamp(seg.start)} – ${formatTimestamp(seg.end)}]`,
          size: 18,
          color: '64748B',
          font: 'Consolas',
        })
      );
    }

    if (headerRuns.length > 0) {
      segmentParagraphs.push(
        new Paragraph({
          spacing: { before: 220, after: 60 },
          children: headerRuns,
        })
      );
    }

    segmentParagraphs.push(
      new Paragraph({
        spacing: { before: headerRuns.length > 0 ? 0 : 160, after: 120, line: 300 },
        children: [
          new TextRun({
            text: seg.text.trim(),
            size: 22,
            color: '0F172A',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    creator: 'WartaScribe',
    title: record.title,
    description: 'Transkrip Jurnalistik dibuat secara lokal di WartaScribe',
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: record.title,
                bold: true,
                size: 34,
                color: '0F172A',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Transkrip Jurnalistik • WartaScribe',
                italics: true,
                size: 20,
                color: '475569',
              }),
            ],
          }),
          metaTable,
          new Paragraph({
            spacing: { before: 240, after: 120 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
            },
            children: [
              new TextRun({
                text: 'NASKAH TRANSKRIP',
                bold: true,
                size: 20,
                color: '475569',
              }),
            ],
          }),
          ...segmentParagraphs,
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 400 },
            children: [
              new TextRun({
                text: `Diekspor dari WartaScribe pada ${formatDateId(Date.now())}`,
                italics: true,
                size: 16,
                color: '94A3B8',
              }),
            ],
          }),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

export function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadTranscript(
  record: TranscriptRecord,
  format: 'txt' | 'docx' | 'srt' | 'vtt',
  options: ExportOptions
): Promise<void> {
  const baseName = sanitizeFileName(record.title);

  if (format === 'txt') {
    const content = buildTxtContent(record, options);
    triggerFileDownload(new Blob([content], { type: 'text/plain;charset=utf-8' }), `${baseName}.txt`);
    return;
  }

  if (format === 'srt') {
    const content = buildSrtContent(record, options.includeSpeakers);
    triggerFileDownload(new Blob([content], { type: 'application/x-subrip;charset=utf-8' }), `${baseName}.srt`);
    return;
  }

  if (format === 'vtt') {
    const content = buildVttContent(record, options.includeSpeakers);
    triggerFileDownload(new Blob([content], { type: 'text/vtt;charset=utf-8' }), `${baseName}.vtt`);
    return;
  }

  const blob = await buildDocxBlob(record, options);
  triggerFileDownload(blob, `${baseName}.docx`);
}
