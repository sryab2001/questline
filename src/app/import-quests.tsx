import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { SysButton } from '@/components/sys-button';
import { SysText } from '@/components/sys-text';
import { SystemWindow } from '@/components/system-window';
import { TASK_ICON } from '@/components/task-icon';
import { readMeta, writeMeta } from '@/db/client';
import { addHabit, saveMainQuest } from '@/db/actions';
import { type PackQuest, parsePack, type QuestPack, questFromPack, taskXp } from '@/engine';
import { type PlayerData, usePlayerState } from '@/hooks/use-player-state';
import { playSound } from '@/sound';
import { colors, fonts } from '@/theme';

const PACK_KEY = 'quest_pack';

function savedPack(): QuestPack | null {
  try {
    const raw = readMeta(PACK_KEY);
    if (!raw) return null;
    const r = parsePack(raw);
    return 'pack' in r ? r.pack : null;
  } catch {
    return null;
  }
}

/**
 * Import a file of Main Quests (a study plan turned into quests) and accept them
 * wave by wave. The file stays on this phone; only accepted quests sync.
 */
export default function ImportQuestsScreen() {
  const player = usePlayerState();
  const [pack, setPack] = useState<QuestPack | null>(savedPack);
  const [open, setOpen] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<PackQuest | null>(null);
  if (!player) return null;

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    let text: string;
    try {
      text = await new File(res.assets[0].uri).text();
    } catch (e) {
      Alert.alert("Couldn't read the file", e instanceof Error ? e.message : String(e));
      return;
    }
    const r = parsePack(text);
    if ('error' in r) {
      Alert.alert('Not a quest file', r.error);
      return;
    }
    writeMeta(PACK_KEY, JSON.stringify(r.pack));
    setPack(r.pack);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const accepted = new Set(player.mainQuests.map((q) => q.data.templateId).filter(Boolean));
  const waves = pack ? [...new Set(pack.quests.map((q) => q.wave))].sort((a, b) => a - b) : [];
  const waveDone = (w: number) => pack!.quests.filter((q) => q.wave === w).every((q) => accepted.has(`pack:${q.id}`));
  const nextWave = waves.find((w) => !waveDone(w));

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title="IMPORT QUESTS" />
        {!pack ? (
          <SystemWindow title="QUEST FILE" variant="epic">
            <SysText style={{ fontSize: 14, lineHeight: 20, color: colors.text }}>
              Pick a Questline quest file (.json), for example a study plan turned into Main Quests. It stays on this phone; only the quests you accept are
              saved and synced.
            </SysText>
            <SysButton label="CHOOSE FILE" onPress={pick} />
          </SystemWindow>
        ) : (
          <>
            <SystemWindow title={pack.name.toUpperCase()} variant="epic">
              <SysText style={{ fontSize: 13, lineHeight: 19, color: colors.textSoft }}>
                {pack.quests.length} Main Quests in {waves.length} waves. Take one wave at a time: accept the next wave when the current one is well underway.
              </SysText>
              {nextWave !== undefined ? (
                <SysText variant="caption" style={{ color: colors.epic }}>
                  Next up: wave {nextWave}
                </SysText>
              ) : (
                <SysText variant="caption" style={{ color: colors.gold }}>
                  Every quest in this file is accepted.
                </SysText>
              )}
              <SysButton label="CHOOSE ANOTHER FILE" variant="ghost" onPress={pick} />
            </SystemWindow>

            {waves.map((w) => (
              <View key={w} style={{ gap: 10 }}>
                <SysText variant="label">
                  WAVE {w}
                  {waveDone(w) ? ' · ACCEPTED' : ''}
                </SysText>
                {pack.quests
                  .filter((q) => q.wave === w)
                  .map((q) => {
                    const taken = accepted.has(`pack:${q.id}`);
                    const expanded = open === q.id;
                    const tasks = q.chapters.flatMap((c) => c.tasks);
                    return (
                      <SystemWindow key={q.id} title={q.stat} variant={taken ? 'gold' : 'system'}>
                        <Pressable onPress={() => setOpen(expanded ? null : q.id)} accessibilityRole="button" accessibilityState={{ expanded }} style={{ gap: 4 }}>
                          <SysText style={styles.name}>[{q.name}]</SysText>
                          {q.summary ? <SysText style={{ fontSize: 13, lineHeight: 19, color: colors.textSoft }}>{q.summary}</SysText> : null}
                          <SysText variant="caption" style={{ fontSize: 12 }}>
                            {q.chapters.length} chapters · {tasks.length} quests
                            {q.chapters.some((c) => c.optional) ? ' · last chapter optional' : ''}
                          </SysText>
                          <SysText variant="caption" style={{ fontSize: 11, color: colors.epic }}>
                            {expanded ? 'Hide chapters ▴' : 'Show chapters ▾'}
                          </SysText>
                        </Pressable>
                        {expanded
                          ? q.chapters.map((ch, ci) => (
                              <View key={ci} style={styles.chapter}>
                                <SysText style={styles.chapterTitle}>
                                  CH.{ci + 1} {ch.title}
                                  {ch.optional ? ' (OPTIONAL)' : ''}
                                </SysText>
                                {ch.tasks.map((t, ti) => (
                                  <View key={ti} style={styles.task}>
                                    <MaterialCommunityIcons name={TASK_ICON[t.boss ? 'boss' : t.type]} size={16} color={t.boss ? colors.dangerSoft : colors.epic} />
                                    <SysText style={{ flex: 1, fontSize: 13, color: colors.text }}>
                                      {t.boss ? 'BOSS: ' : ''}
                                      {t.title}
                                    </SysText>
                                    <SysText style={styles.grade}>
                                      {t.grade} · {taskXp(t)}
                                    </SysText>
                                  </View>
                                ))}
                              </View>
                            ))
                          : null}
                        <SysButton label={taken ? 'ACCEPTED · ACCEPT AGAIN' : 'ACCEPT QUEST'} variant={taken ? 'ghost' : 'primary'} onPress={() => setAccepting(q)} />
                      </SystemWindow>
                    );
                  })}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {accepting ? <AcceptModal quest={accepting} player={player} onClose={() => setAccepting(null)} /> : null}
    </SafeAreaView>
  );
}

function AcceptModal({ quest: q, player, onClose }: { quest: PackQuest; player: PlayerData; onClose: () => void }) {
  const existing = q.habit ? player.habits.find((h) => !h.archived && h.name.trim().toLowerCase() === q.habit!.name.toLowerCase()) : undefined;
  const [withHabit, setWithHabit] = useState(!!q.habit);
  const [busy, setBusy] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      let habitId: string | null = null;
      if (q.habit && withHabit) habitId = existing ? existing.id : await addHabit({ ...q.habit });
      await saveMainQuest(null, q.name, questFromPack(q, habitId));
      playSound('quest');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <SystemWindow title="ACCEPT MAIN QUEST" variant="epic" pulse>
          <SysText style={styles.name}>[{q.name}]</SysText>
          <SysText variant="caption" style={{ textAlign: 'center' }}>
            It goes to your Class tab. Chapters open one at a time.
          </SysText>
          {q.habit ? (
            <Pressable
              onPress={() => setWithHabit((v) => !v)}
              style={[styles.option, withHabit && { borderColor: colors.epic }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: withHabit }}>
              <MaterialCommunityIcons name={withHabit ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={withHabit ? colors.epic : colors.textMuted} />
              <View style={{ flex: 1 }}>
                <SysText style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.text }}>
                  {existing ? `Link your "${existing.name}" quest` : `Add daily quest "${q.habit.name}"`}
                </SysText>
                {!existing ? (
                  <SysText variant="caption" style={{ fontSize: 11 }}>
                    {q.habit.target}
                    {q.habit.unit ? ` ${q.habit.unit}` : ''}
                    {q.habit.minTarget ? ` · minimum ${q.habit.minTarget}` : ''}
                  </SysText>
                ) : null}
              </View>
            </Pressable>
          ) : null}
          <SysButton label={busy ? 'ACCEPTING…' : 'ACCEPT'} disabled={busy} onPress={accept} />
          <SysButton label="CANCEL" variant="ghost" onPress={onClose} />
        </SystemWindow>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  name: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  chapter: { borderWidth: 1, borderColor: colors.borderMuted, padding: 10, gap: 6 },
  chapterTitle: { fontFamily: fonts.displaySemi, fontSize: 14, letterSpacing: 0.8, color: colors.text },
  task: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 26 },
  grade: { fontFamily: fonts.display, fontSize: 12, color: colors.epic },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,4,9,0.88)', justifyContent: 'center', padding: 20 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.borderMuted, padding: 10, minHeight: 56 },
});
