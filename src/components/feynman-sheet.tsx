import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { linkHost, taskXp, type QuestTask } from '@/engine';
import { checkExplanation } from '@/review/report';
import { useSyncStatus } from '@/sync/status';
import { colors, fonts } from '@/theme';

import { SysButton } from './sys-button';
import { SysText } from './sys-text';
import { SystemWindow } from './system-window';

export interface ClearResult {
  /** Saved on the quest as "what I learned". */
  note: string;
  /** Add to the Recall deck: an explanation card, or a re-solve card for built work. */
  card: { kind: 'explain' | 'resolve'; explanation: string; example: string; gap: string } | null;
}

/**
 * Clearing a quest. Learn quests ask for a Feynman explanation (plain words, an
 * example, the gap you hit) that becomes a Recall card; built work becomes a
 * "re-solve without help" card.
 */
export function FeynmanSheet({ task, onClose, onSave }: { task: QuestTask; onClose: () => void; onSave: (r: ClearResult) => void }) {
  // Learn and practice topics get explained; built work gets re-solved later.
  const feynman = task.type !== 'build';
  const [explanation, setExplanation] = useState('');
  const [example, setExample] = useState('');
  const [gap, setGap] = useState('');
  // A Boss (a mock round, a project) is rarely worth a card; the player can still opt in.
  const [toRecall, setToRecall] = useState(!task.boss);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signedIn = useSyncStatus().signedIn;
  const criteria = task.criteria ?? [];

  const check = async () => {
    setChecking(true);
    setError(null);
    try {
      setFeedback((await checkExplanation({ topic: task.title, criteria, explanation, example })).feedback);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  const save = () => {
    const wantsCard = toRecall && (feynman ? explanation.trim().length > 0 : task.type === 'build');
    onSave({
      note: explanation.trim(),
      card: wantsCard ? { kind: feynman ? 'explain' : 'resolve', explanation, example, gap } : null,
    });
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="height" style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <SystemWindow title={task.boss ? 'BOSS DEFEATED' : feynman ? 'EXPLAIN IT' : 'QUEST CLEARED'} variant={task.boss ? 'gold' : 'epic'} pulse>
            <SysText style={styles.title}>{task.title}</SysText>
            <SysText variant="caption" style={{ textAlign: 'center' }}>
              +{taskXp(task)} EXP
            </SysText>

            {task.link ? (
              <Pressable onPress={() => Linking.openURL(task.link!).catch(() => {})} accessibilityRole="link" style={styles.toggle}>
                <MaterialCommunityIcons name="book-open-variant" size={18} color={colors.cyan} />
                <SysText style={{ flex: 1, fontSize: 12, color: colors.cyan }}>Study from {linkHost(task.link)}</SysText>
              </Pressable>
            ) : null}

            {criteria.length ? (
              <View style={styles.criteria}>
                <SysText variant="label" style={{ fontSize: 11 }}>
                  {feynman ? 'YOUR EXPLANATION SHOULD COVER' : 'DONE WHEN YOU CAN'}
                </SysText>
                {criteria.map((c) => (
                  <SysText key={c} style={{ fontSize: 12, lineHeight: 17, color: colors.textSoft }}>
                    · {c}
                  </SysText>
                ))}
              </View>
            ) : null}

            {feynman ? (
              <>
                <SysText variant="caption" style={{ lineHeight: 18 }}>
                  Explain it as if to someone new to it, in plain words. Where you get stuck is exactly what to go back to.
                </SysText>
                <Field label="IN PLAIN WORDS" value={explanation} onChange={setExplanation} placeholder="An index is like a book's index: instead of reading every page…" big />
                <Field label="ONE EXAMPLE" value={example} onChange={setExample} placeholder="Looking up a user by email goes from a full scan to…" />
                <Field label="WHERE I GOT STUCK (OPTIONAL)" value={gap} onChange={setGap} placeholder="Not sure why a leading wildcard can't use it" />
                {signedIn ? (
                  checking ? (
                    <ActivityIndicator color={colors.epic} />
                  ) : (
                    <SysButton label="CHECK WITH THE SYSTEM" variant="ghost" disabled={explanation.trim().length < 20} onPress={check} />
                  )
                ) : null}
                {feedback ? (
                  <View style={styles.feedback}>
                    <SysText style={{ fontSize: 13, lineHeight: 19, color: colors.text }}>{feedback}</SysText>
                    <SysText variant="caption" style={{ fontSize: 10 }}>
                      Revise above if it helps; the card keeps your words.
                    </SysText>
                  </View>
                ) : null}
                {error ? <SysText style={{ fontSize: 12, color: colors.dangerSoft }}>{error}</SysText> : null}
                {signedIn && !feedback ? (
                  <SysText variant="caption" style={{ fontSize: 10, lineHeight: 14 }}>
                    The check sends this explanation and the topic to the AI on your server, only when you tap it.
                  </SysText>
                ) : null}
              </>
            ) : (
              <Field label="WHAT DID YOU BUILD OR LEARN? (OPTIONAL)" value={explanation} onChange={setExplanation} placeholder="Sliding window with a counts map; shrink while invalid" />
            )}

            {feynman || task.type === 'build' ? (
              <Pressable onPress={() => setToRecall((v) => !v)} style={styles.toggle} accessibilityRole="checkbox" accessibilityState={{ checked: toRecall }}>
                <MaterialCommunityIcons name={toRecall ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={toRecall ? colors.epic : colors.textMuted} />
                <SysText style={{ flex: 1, fontSize: 13, color: colors.text }}>
                  {feynman ? 'Add to my Recall deck (first review tomorrow)' : 'Re-solve it without help in 3 days (Recall deck)'}
                </SysText>
              </Pressable>
            ) : null}

            <SysButton label="CLEAR QUEST" variant={task.boss ? 'gold' : 'primary'} onPress={save} />
            <SysButton label="CANCEL" variant="ghost" onPress={onClose} />
          </SystemWindow>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, value, onChange, placeholder, big, max = 4000 }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; big?: boolean; max?: number }) {
  return (
    <View style={{ gap: 4 }}>
      <SysText variant="label" style={{ fontSize: 11 }}>
        {label}
      </SysText>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        maxLength={max}
        placeholder={placeholder}
        placeholderTextColor={colors.textDone}
        style={[styles.input, big && { minHeight: 110 }]}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,4,9,0.9)' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  title: { fontFamily: fonts.display, fontSize: 20, textAlign: 'center', color: colors.text },
  criteria: { gap: 2, borderWidth: 1, borderColor: colors.borderMuted, padding: 10 },
  feedback: { gap: 4, borderWidth: 1, borderColor: colors.epic, backgroundColor: colors.epicPanel, padding: 10 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  input: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.borderMuted,
    backgroundColor: colors.panelRow,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
});
