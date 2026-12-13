// Detail for learning items: progress, study streak, pace, topics due for review, and
// the topics themselves grouped by section.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { type TrackedItem, useTracker } from '@/data/tracker';
import { reviewTopic, setTopicDone, type TopicRow } from '@/db/actions';
import { dueForReview } from '@/engine';
import { alpha, useColors } from '@/theme';
import { Bar, Card, IconButton, Ring, Row, Section, Stat, T } from '@/ui';

import { ago, colorOf, fmtDay } from './item-look';

export function TopicsDetail({ t }: { t: TrackedItem }) {
  const data = useTracker()!;
  const c = useColors();
  const { item, summary: s } = t;
  const st = t.topicStats!;
  const color = colorOf(item, c);
  const now = data.now.getTime();
  const byId = new Map((t.topics ?? []).map((r) => [r.id, r]));
  const review = (t.topics ?? []).filter((r) => dueForReview(r, item.target, now));
  const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
  const [closed, setClosed] = useState<Set<string>>(() => new Set(st.sections.filter((x) => x.done === x.topics.length && x.topics.length > 0).map((x) => x.name)));

  const toggle = async (r: TopicRow) => {
    await setTopicDone(r, !r.doneAt);
    Haptics.impactAsync(r.doneAt ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  return (
    <>
      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 12 }}>
        <Ring size={168} progress={st.total ? st.done / st.total : 0} color={color} width={14}>
          <T variant="large" style={{ fontSize: 40, lineHeight: 46 }}>
            {st.total ? `${Math.round((st.done / st.total) * 100)}%` : '0%'}
          </T>
          <T variant="caption">
            {st.done} of {st.total} topics
          </T>
        </Ring>
        <T variant="caption" style={{ textAlign: 'center' }}>
          {s.lastAt ? `Studied ${ago(s.lastAt, now)}` : 'Tick a topic once you’ve learned it'}
          {st.perWeek ? ` · ${st.perWeek} a week` : ''}
          {st.finishAt ? ` · done around ${new Date(st.finishAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : ''}
        </T>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat icon="fire" iconColor={c.warn} label="Study streak" value={plural(s.streaks.current)} sub={s.streaks.currentFrom ? `Since ${fmtDay(s.streaks.currentFrom)}` : 'Starts with the next topic'} />
        <Stat
          icon="trophy-outline"
          iconColor={c.warn}
          label="Longest"
          value={plural(s.streaks.longest?.length ?? 0)}
          sub={s.streaks.longest ? `${fmtDay(s.streaks.longest.from)} – ${fmtDay(s.streaks.longest.to, true)}` : '–'}
        />
      </View>

      {review.length ? (
        <Section title={`To review · ${review.length}`}>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {review.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 10, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
                <MaterialCommunityIcons name="history" size={20} color={c.warn} />
                <View style={{ flex: 1 }}>
                  <T variant="label" numberOfLines={1}>
                    {r.title}
                  </T>
                  <T variant="caption">Learned {fmtDay(data.dayOf(new Date(r.doneAt!)))}</T>
                </View>
                {r.link ? <IconButton icon="open-in-new" size={18} color={c.accent} label={`Open study material for ${r.title}`} onPress={() => WebBrowser.openBrowserAsync(r.link)} /> : null}
                <Pressable
                  onPress={() => reviewTopic(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${r.title} reviewed`}
                  style={({ pressed }) => ({ paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: alpha(color, 0.16), justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <T variant="small" color={color}>
                    Reviewed
                  </T>
                </Pressable>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {st.sections.map((sec) => {
        const isClosed = closed.has(sec.name);
        return (
          <Section
            key={sec.name || '_'}
            title={sec.name || 'Topics'}
            right={
              <Pressable
                onPress={() => {
                  const next = new Set(closed);
                  if (isClosed) next.delete(sec.name);
                  else next.add(sec.name);
                  setClosed(next);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={isClosed ? `Show ${sec.name}` : `Hide ${sec.name}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <T variant="small">
                  {sec.done}/{sec.topics.length}
                </T>
                <MaterialCommunityIcons name={isClosed ? 'chevron-down' : 'chevron-up'} size={16} color={c.muted} />
              </Pressable>
            }>
            {isClosed ? (
              <Bar value={sec.done / sec.topics.length} color={color} />
            ) : (
              <Card style={{ gap: 0, paddingVertical: 4, paddingRight: 8 }}>
                {sec.topics.map((tp, i) => {
                  const r = byId.get(tp.id)!;
                  const done = !!r.doneAt;
                  return (
                    <View key={tp.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
                      <Pressable
                        onPress={() => toggle(r)}
                        hitSlop={6}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: done }}
                        accessibilityLabel={r.title}
                        style={{ paddingRight: 12, paddingVertical: 8 }}>
                        <View
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 12,
                            borderWidth: done ? 0 : 2,
                            borderColor: c.faint,
                            backgroundColor: done ? color : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          {done ? <MaterialCommunityIcons name="check" size={15} color="#FFFFFF" /> : null}
                        </View>
                      </Pressable>
                      <Pressable
                        onPress={() => router.push({ pathname: '/topic', params: { itemId: item.id, id: r.id } })}
                        accessibilityRole="button"
                        accessibilityHint="Edit topic"
                        style={({ pressed }) => ({ flex: 1, paddingVertical: 8, opacity: pressed ? 0.5 : 1 })}>
                        <T variant="body" color={done ? c.muted : c.text} numberOfLines={2}>
                          {r.title}
                        </T>
                        {r.note ? (
                          <T variant="caption" numberOfLines={1}>
                            {r.note}
                          </T>
                        ) : null}
                      </Pressable>
                      {r.link ? <IconButton icon="book-open-page-variant-outline" size={18} color={c.accent} label={`Open study material for ${r.title}`} onPress={() => WebBrowser.openBrowserAsync(r.link)} /> : null}
                    </View>
                  );
                })}
              </Card>
            )}
          </Section>
        );
      })}

      <Card style={{ paddingVertical: 4 }}>
        <Row label="Add a topic" icon="plus" iconColor={color} first onPress={() => router.push({ pathname: '/topic', params: { itemId: item.id } })} />
        <Row label="Study calendar" icon="calendar-month-outline" iconColor={color} onPress={() => router.push({ pathname: '/history', params: { id: item.id } })} />
      </Card>
    </>
  );
}
