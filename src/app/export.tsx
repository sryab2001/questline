// Export checks, log entries and the journal as CSV files to share (doctor, backup, spreadsheet).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { db } from '@/db/client';
import { checks, entries, items, journal, lists, tags } from '@/db/schema';
import { addDays, localStamp, toCsv } from '@/engine';
import { useTracker } from '@/data/tracker';
import { useColors } from '@/theme';
import { Card, Row, Screen, Section, Segmented, T } from '@/ui';
import { and, gte, isNull } from 'drizzle-orm';

type Range = '30' | '90' | 'all';
type Kind = 'checks' | 'log' | 'journal';

const MOOD = ['', 'Awful', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY = ['', 'Drained', 'Tired', 'Steady', 'Energised', 'Charged'];

async function build(kind: Kind, from: string | null): Promise<{ name: string; csv: string; count: number }> {
  if (kind === 'checks') {
    const listName = new Map((await db.select().from(lists)).map((l) => [l.id, l.name]));
    const itemById = new Map((await db.select().from(items)).map((i) => [i.id, i]));
    const rows = await db
      .select()
      .from(checks)
      .where(from ? and(isNull(checks.deletedAt), gte(checks.day, from)) : isNull(checks.deletedAt));
    rows.sort((a, b) => a.at - b.at);
    const out = rows
      .filter((r) => itemById.has(r.itemId) && !itemById.get(r.itemId)!.deletedAt)
      .map((r) => {
        const it = itemById.get(r.itemId)!;
        const [date, time] = localStamp(r.at);
        return [r.day, date, time, listName.get(it.listId) ?? '', it.name, it.kind === 'limit' ? 'screen time (min)' : it.kind, r.amount, it.note];
      });
    return { name: 'checks', count: out.length, csv: toCsv(['day', 'date', 'time', 'list', 'item', 'kind', 'amount', 'note'], out) };
  }
  if (kind === 'log') {
    const listName = new Map((await db.select().from(lists)).map((l) => [l.id, l.name]));
    const tagName = new Map((await db.select().from(tags)).map((t) => [t.id, t.name]));
    const rows = await db
      .select()
      .from(entries)
      .where(from ? and(isNull(entries.deletedAt), gte(entries.day, from)) : isNull(entries.deletedAt));
    rows.sort((a, b) => a.at - b.at);
    const out = rows.map((r) => {
      const [date, time] = localStamp(r.at);
      return [r.day, date, time, listName.get(r.listId) ?? '', r.text, tagName.get(r.tagId) ?? '', r.amount ?? '', r.unit, r.note];
    });
    return { name: 'log', count: out.length, csv: toCsv(['day', 'date', 'time', 'list', 'what', 'tag', 'amount', 'unit', 'note'], out) };
  }
  const rows = await db
    .select()
    .from(journal)
    .where(from ? and(isNull(journal.deletedAt), gte(journal.day, from)) : isNull(journal.deletedAt));
  rows.sort((a, b) => (a.day < b.day ? -1 : 1));
  const out = rows.map((r) => [r.day, MOOD[r.mood] ?? '', ENERGY[r.energy] ?? '', r.text]);
  return { name: 'journal', count: out.length, csv: toCsv(['day', 'mood', 'energy', 'text'], out) };
}

export default function Export() {
  const data = useTracker();
  const c = useColors();
  const [range, setRange] = useState<Range>('90');
  const [busy, setBusy] = useState<Kind | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!data) return null;

  const run = async (kind: Kind) => {
    setBusy(kind);
    setNote(null);
    try {
      const from = range === 'all' ? null : addDays(data.today, -Number(range) + 1);
      const { name, csv, count } = await build(kind, from);
      if (!count) {
        setNote('Nothing to export in that range.');
        return;
      }
      const file = new File(Paths.cache, `questline-${name}-${data.today}.csv`);
      if (file.exists) file.delete();
      file.create();
      file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `Share ${name}` });
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Export" back="Settings" subtitle="CSV files that open in Excel or Google Sheets. Share them to email, Drive or WhatsApp.">
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: '30', label: '30 days' },
          { value: '90', label: '90 days' },
          { value: 'all', label: 'Everything' },
        ]}
      />
      <Section>
        <Card style={{ paddingVertical: 4 }}>
          <Row label="Meds and habits (every check)" icon="pill" iconColor={c.accent} first onPress={() => run('checks')} />
          <Row label="Log (things done)" icon="format-list-checks" iconColor={c.accent} onPress={() => run('log')} />
          <Row label="Journal" icon="notebook-outline" iconColor={c.accent} onPress={() => run('journal')} />
        </Card>
      </Section>
      {busy ? <ActivityIndicator color={c.accent} /> : null}
      {note ? <T variant="caption">{note}</T> : null}
      <T variant="caption" style={{ paddingHorizontal: 4 }}>
        For a doctor&apos;s visit, &quot;Meds and habits&quot; over 30 or 90 days shows every dose with its time.
      </T>
    </Screen>
  );
}
