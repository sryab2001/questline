'use no memo';
// ^ Widget components are called as plain functions by react-native-android-widget,
// outside React. The React Compiler would add a cache hook to them, which throws
// there and leaves the widget black.

import { FlexWidget, TextWidget } from 'react-native-android-widget';

// The widget renders natively, outside React Native, so colours are literal hex.
const C = {
  bg: '#1c1d21',
  row: '#26282d',
  text: '#f2f3f5',
  muted: '#9a9ea8',
  accent: '#4f8cff',
  done: '#3fb950',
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
export function TodayWidget({ rows, height }: { rows: WidgetRow[]; height: number }) {
  const done = rows.filter((r) => r.done).length;
  const fit = Math.max(1, Math.floor((height - HEADER_HEIGHT - 20) / ROW_HEIGHT));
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
    </FlexWidget>
  );
}
