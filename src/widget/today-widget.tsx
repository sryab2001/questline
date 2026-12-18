'use no memo';
// ^ Widget components are called as plain functions by react-native-android-widget,
// outside React. The React Compiler would add a cache hook to them, which throws
// there and leaves the widget black.

import { FlexWidget, TextWidget } from 'react-native-android-widget';

// The widget renders natively, outside React Native, so colours are literal hex.
const C = {
  bg: '#1C1C1E',
  row: '#2C2C2E',
  text: '#F5F5F7',
  muted: '#8E8E93',
  accent: '#0A84FF',
  done: '#30D158',
} as const;

const ROW_HEIGHT = 36;
const HEADER_HEIGHT = 30;

export interface WidgetRow {
  id: string;
  name: string;
  progress: number;
  target: number;
  done: boolean;
  /** "last 14:30", or the dose note. */
  detail: string;
}

/** A one-tap log button: logs `text` on the Log page `listId`. */
export interface WidgetChip {
  listId: string;
  text: string;
  tagId: string;
}

/** Shown instead of a black box if building the widget ever fails. */
export function WidgetError({ message }: { message: string }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: C.bg, borderRadius: 16, padding: 12, flexDirection: 'column', flexGap: 4 }}>
      <TextWidget text="Today" style={{ fontSize: 15, color: C.text }} />
      <TextWidget text={message} maxLines={3} truncate="END" style={{ fontSize: 11, color: C.muted }} />
    </FlexWidget>
  );
}

/** Today's items on the home screen. Tap the circle to check one; tap anything else to open the app. */
export function TodayWidget({ rows, chips = [], height }: { rows: WidgetRow[]; chips?: WidgetChip[]; height: number }) {
  const done = rows.filter((r) => r.done).length;
  // The chip row takes one row's height when there's anything to log.
  const fit = Math.max(1, Math.floor((height - HEADER_HEIGHT - 20) / ROW_HEIGHT) - (chips.length ? 1 : 0));
  const ordered = [...rows.filter((r) => !r.done), ...rows.filter((r) => r.done)];
  const shown = ordered.slice(0, rows.length > fit ? fit - 1 : fit);
  const hidden = rows.length - shown.length;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Today"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: C.bg, borderRadius: 16, padding: 10, flexDirection: 'column', flexGap: 4 }}>
      <FlexWidget style={{ width: 'match_parent', height: HEADER_HEIGHT - 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TextWidget text="Today" style={{ fontSize: 15, color: C.text }} />
        <TextWidget text={rows.length ? `${done}/${rows.length}` : ''} style={{ fontSize: 13, color: C.muted }} />
      </FlexWidget>
      {rows.length === 0 ? <TextWidget text="Nothing due today. Tap to open." style={{ fontSize: 13, color: C.muted }} /> : null}
      {shown.map((r) => (
        <FlexWidget
          key={r.id}
          style={{ width: 'match_parent', height: ROW_HEIGHT - 4, flexDirection: 'row', alignItems: 'center', backgroundColor: C.row, borderRadius: 10, paddingLeft: 10 }}>
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget text={r.name} maxLines={1} truncate="END" style={{ fontSize: 13, color: r.done ? C.muted : C.text }} />
            {r.detail ? <TextWidget text={r.detail} maxLines={1} truncate="END" style={{ fontSize: 10, color: C.muted }} /> : null}
          </FlexWidget>
          <TextWidget text={r.target > 1 ? `${r.progress}/${r.target}` : ''} style={{ fontSize: 12, color: r.done ? C.done : C.muted, marginRight: 4 }} />
          <FlexWidget
            clickAction={r.done ? 'OPEN_APP' : 'CHECK'}
            clickActionData={{ itemId: r.id }}
            accessibilityLabel={r.done ? `${r.name} done` : `Check ${r.name}`}
            style={{ width: 40, height: ROW_HEIGHT - 4, alignItems: 'center', justifyContent: 'center' }}>
            <TextWidget text={r.done ? '✓' : '○'} style={{ fontSize: 18, color: r.done ? C.done : C.accent }} />
          </FlexWidget>
        </FlexWidget>
      ))}
      {hidden > 0 ? <TextWidget text={`+${hidden} more`} style={{ fontSize: 11, color: C.muted }} /> : null}
      {chips.length ? (
        <FlexWidget style={{ width: 'match_parent', height: ROW_HEIGHT - 4, flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
          {chips.map((ch) => (
            <FlexWidget
              key={ch.text}
              clickAction="LOG"
              clickActionData={{ listId: ch.listId, text: ch.text, tagId: ch.tagId }}
              accessibilityLabel={`Log ${ch.text}`}
              style={{ flex: 1, height: ROW_HEIGHT - 8, borderRadius: 14, backgroundColor: C.row, alignItems: 'center', justifyContent: 'center', paddingLeft: 6, paddingRight: 6 }}>
              <TextWidget text={`+ ${ch.text}`} maxLines={1} truncate="END" style={{ fontSize: 11, color: C.text }} />
            </FlexWidget>
          ))}
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}
