import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { SysButton } from '@/components/sys-button';
import { SysText } from '@/components/sys-text';
import { SystemWindow } from '@/components/system-window';
import { addRecallQuest, type CardRow, deleteCard, reviewCard } from '@/db/actions';
import { isDue, previewIntervals, type RecallRating, retention } from '@/engine';
import { usePlayerState } from '@/hooks/use-player-state';
import { playSound } from '@/sound';
import { colors, fonts } from '@/theme';

const RATINGS: { rating: RecallRating; label: string; hint: string; color: string }[] = [
  { rating: 'again', label: 'AGAIN', hint: 'Blanked', color: colors.dangerSoft },
  { rating: 'hard', label: 'HARD', hint: 'Got it, slowly', color: colors.gold },
  { rating: 'good', label: 'GOOD', hint: 'Got it', color: colors.cyan },
  { rating: 'easy', label: 'EASY', hint: 'Instantly', color: colors.epic },
];

const criteriaOf = (c: CardRow): string[] => {
  try {
    const v = JSON.parse(c.criteriaJson);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};
const days = (n: number) => (n === 1 ? '1 day' : n < 30 ? `${n} days` : n < 365 ? `${Math.round(n / 30)} mo` : `${Math.round(n / 365)} y`);
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * The Recall deck: spaced repetition for what you explained (Feynman cards) and
 * what you built (re-solve cards). Recall first, then reveal and rate honestly.
 */
export default function RecallScreen() {
  const player = usePlayerState();
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  if (!player) return null;
  const { today } = player;
  const due = player.cards.filter((c) => isDue(c, today)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const card = due[0];
  const hasQuest = player.habits.some((h) => h.source === 'recall' && !h.archived);
  const weak = retention(player.recallReviews);

  const rate = async (rating: RecallRating) => {
    if (!card) return;
    setRevealed(false);
    setDone((n) => n + 1);
    await reviewCard(card, rating);
    playSound(rating === 'again' ? 'tick' : 'quest');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="RECALL"
          right={
            player.cards.length ? (
              <Pressable onPress={() => setBrowsing((v) => !v)} hitSlop={8} accessibilityRole="button" accessibilityLabel={browsing ? 'Review due cards' : 'Browse the deck'}>
                <MaterialCommunityIcons name={browsing ? 'cards-outline' : 'format-list-bulleted'} size={22} color={colors.textMuted} />
              </Pressable>
            ) : undefined
          }
        />

        {browsing ? (
          <Deck cards={player.cards} today={today} />
        ) : !player.cards.length ? (
          <SystemWindow title="THE DECK IS EMPTY">
            <SysText style={{ fontSize: 14, lineHeight: 20, color: colors.text }}>
              Clear a Learn quest in a Main Quest and explain it in plain words: it becomes a card here. Built work becomes a &quot;re-solve it without help&quot; card.
            </SysText>
            <SysText variant="caption" style={{ lineHeight: 17 }}>
              Each card comes back just before you would forget it: tomorrow, then in 3 days, then further apart every time you remember.
            </SysText>
          </SystemWindow>
        ) : card ? (
          <SystemWindow title={`${due.length} DUE${done ? ` · ${done} DONE` : ''}`} variant="epic">
            <SysText variant="caption">{card.group}</SysText>
            <SysText style={styles.prompt}>{card.prompt}</SysText>
            <SysText style={{ fontSize: 13, lineHeight: 19, color: colors.textMuted }}>
              {card.kind === 'resolve'
                ? 'Solve or build it again from a blank page, without looking anything up. Then reveal and compare.'
                : 'Explain it out loud or on paper, in plain words, with an example. Then reveal what you wrote last time.'}
            </SysText>
            {!revealed ? (
              <SysButton label="SHOW MY NOTES" onPress={() => setRevealed(true)} />
            ) : (
              <>
                <Answer card={card} />
                <SysText variant="label" style={{ fontSize: 11, textAlign: 'center' }}>
                  HOW WELL DID YOU RECALL IT?
                </SysText>
                <View style={styles.ratings}>
                  {RATINGS.map((r) => {
                    const next = previewIntervals(card, today)[r.rating];
                    return (
                      <Pressable
                        key={r.rating}
                        onPress={() => rate(r.rating)}
                        style={({ pressed }) => [styles.rating, { borderColor: r.color, opacity: pressed ? 0.7 : 1 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`${r.label}: ${r.hint}. Next review in ${days(next)}`}>
                        <SysText style={{ fontFamily: fonts.display, fontSize: 13, color: r.color }}>{r.label}</SysText>
                        <SysText variant="caption" style={{ fontSize: 10 }}>
                          {days(next)}
                        </SysText>
                      </Pressable>
                    );
                  })}
                </View>
                <SysText variant="caption" style={{ fontSize: 10, textAlign: 'center' }}>
                  Be honest: AGAIN brings it back tomorrow, which is how it sticks.
                </SysText>
              </>
            )}
          </SystemWindow>
        ) : (
          <SystemWindow title="DECK CLEARED" variant="gold">
            <SysText style={{ fontSize: 14, lineHeight: 20, color: colors.text }}>
              {done ? `${done} card${done === 1 ? '' : 's'} reviewed. ` : 'Nothing due today. '}
              Next review: {dayLabel([...player.cards].sort((a, b) => (a.due < b.due ? -1 : 1))[0].due)}.
            </SysText>
          </SystemWindow>
        )}

        {!browsing && player.cards.length && !hasQuest ? (
          <SystemWindow title="MAKE IT A DAILY QUEST?">
            <SysText style={{ fontSize: 13, lineHeight: 19, color: colors.text }}>
              A Recall quest fills itself as you review: 10 cards for a full clear, 3 for a Minimum Clear.
            </SysText>
            <SysButton
              label="ADD RECALL QUEST"
              variant="ghost"
              onPress={async () => {
                await addRecallQuest();
                Alert.alert('Recall quest added', 'It counts the cards you review each day.');
              }}
            />
          </SystemWindow>
        ) : null}

        {!browsing && weak.length ? (
          <SystemWindow title="RETENTION">
            <SysText variant="caption" style={{ lineHeight: 16 }}>
              Cards remembered after a week or more, by quest. Below 80% means review that topic again or explain it more simply.
            </SysText>
            {weak.map((w) => (
              <View key={w.group} style={styles.row}>
                <SysText style={{ flex: 1, fontSize: 13, color: colors.text }}>{w.group}</SysText>
                <SysText style={{ fontFamily: fonts.display, fontSize: 13, color: w.rate < 0.8 ? colors.dangerSoft : colors.cyan }}>{Math.round(w.rate * 100)}%</SysText>
                <SysText variant="caption" style={{ fontSize: 11, width: 64, textAlign: 'right' }}>
                  {w.reviews} reviews
                </SysText>
              </View>
            ))}
          </SystemWindow>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Answer({ card }: { card: CardRow }) {
  const criteria = criteriaOf(card);
  return (
    <View style={styles.answer}>
      {card.explanation ? <Part label={card.kind === 'resolve' ? 'WHAT YOU NOTED' : 'YOUR EXPLANATION'} text={card.explanation} /> : null}
      {card.example ? <Part label="EXAMPLE" text={card.example} /> : null}
      {card.gap ? <Part label="WHERE YOU GOT STUCK" text={card.gap} color={colors.gold} /> : null}
      {criteria.length ? (
        <View style={{ gap: 2 }}>
          <SysText variant="label" style={{ fontSize: 10 }}>
            DONE WHEN YOU CAN
          </SysText>
          {criteria.map((c) => (
            <SysText key={c} style={{ fontSize: 12, lineHeight: 17, color: colors.textSoft }}>
              · {c}
            </SysText>
          ))}
        </View>
      ) : null}
      {!card.explanation && !card.example && !criteria.length ? <SysText variant="caption">No notes on this card.</SysText> : null}
    </View>
  );
}

function Part({ label, text, color = colors.text }: { label: string; text: string; color?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <SysText variant="label" style={{ fontSize: 10 }}>
        {label}
      </SysText>
      <SysText style={{ fontSize: 13, lineHeight: 19, color }}>{text}</SysText>
    </View>
  );
}

function Deck({ cards, today }: { cards: CardRow[]; today: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = new Map<string, CardRow[]>();
  for (const c of cards) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  return (
    <>
      {[...groups.entries()].map(([group, list]) => (
        <SystemWindow key={group} title={`${group.toUpperCase()} · ${list.length}`}>
          {list.map((c) => (
            <View key={c.id} style={{ gap: 6 }}>
              <Pressable
                onPress={() => setOpen((v) => (v === c.id ? null : c.id))}
                onLongPress={() =>
                  Alert.alert('Remove this card?', c.prompt, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => deleteCard(c.id) },
                  ])
                }
                style={styles.row}
                accessibilityRole="button"
                accessibilityHint="Long-press to remove">
                <MaterialCommunityIcons name={c.kind === 'resolve' ? 'hammer-wrench' : 'lightbulb-on-outline'} size={16} color={colors.epic} />
                <SysText style={{ flex: 1, fontSize: 13, color: colors.text }}>{c.prompt}</SysText>
                <SysText variant="caption" style={{ fontSize: 11, color: isDue(c, today) ? colors.cyan : colors.textMuted }}>
                  {isDue(c, today) ? 'due' : dayLabel(c.due)}
                </SysText>
              </Pressable>
              {open === c.id ? <Answer card={c} /> : null}
            </View>
          ))}
        </SystemWindow>
      ))}
      <SysText variant="caption" style={{ fontSize: 11 }}>
        Long-press a card to remove it.
      </SysText>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 18 },
  prompt: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: colors.text },
  answer: { gap: 10, borderWidth: 1, borderColor: colors.borderMuted, backgroundColor: colors.panelRow, padding: 12 },
  ratings: { flexDirection: 'row', gap: 8 },
  rating: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
});
