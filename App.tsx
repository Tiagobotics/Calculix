import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './src/components/Button';
import { SettingsPanel } from './src/components/SettingsPanel';
import { trickFor } from './src/tricks';
import { TabBar, type Tab } from './src/components/TabBar';
import { Text } from './src/components/Text';
import { COURSES, isChallenge, lessonId, type CourseId, type LessonRef } from './src/course';
import { loadSounds, play, setEffects } from './src/effects';
import { myTurn, useFriends, type Answers } from './src/friends';
import type { RoundResult } from './src/game';
import { completeLesson, completeTraining, currentStreak, dayKey, mergeDays, openChest, type LessonStats, type Progress, type Reward } from './src/progress';
import { allowReminders, REMINDERS, setReminders } from './src/reminder';
import { reminderPlan } from './src/reminderPlan';
import { AgeScreen } from './src/screens/AgeScreen';
import { CourseScreen } from './src/screens/CourseScreen';
import { DiplomaScreen } from './src/screens/DiplomaScreen';
import { DuelResultScreen } from './src/screens/DuelResultScreen';
import { DuelScreen } from './src/screens/DuelScreen';
import { FamilyScreen } from './src/screens/FamilyScreen';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LessonScreen } from './src/screens/LessonScreen';
import { PathScreen } from './src/screens/PathScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ReminderScreen } from './src/screens/ReminderScreen';
import { TrickScreen } from './src/screens/TrickScreen';
import { ResultScreen } from './src/screens/ResultScreen';
import { RewardScreen } from './src/screens/RewardScreen';
import { canHaveFriends, useBests, usePrefs, useProgress, useSettings } from './src/storage';
import { useTheme } from './src/theme';

type Screen =
  | { name: 'tabs' }
  | { name: 'trick'; lesson: LessonRef }
  | { name: 'lesson'; lesson: LessonRef; attempt: number }
  | { name: 'reward'; lesson: LessonRef; stats: LessonStats; reward: Reward }
  | { name: 'diploma' }
  | { name: 'reminder' }
  | { name: 'family' }
  | { name: 'game'; round: number }
  | { name: 'result'; result: RoundResult; isNewRecord: boolean; xp: number }
  | { name: 'duel'; duel: string }
  | { name: 'duelResult'; duel: string; xp: number };

export default function App() {
  const t = useTheme();
  const [fontsReady, fontError] = useFonts({ Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black });
  const { settings, change: changeSettings } = useSettings();
  const chosen = settings?.course ?? null;
  const course = COURSES[chosen ?? 'endless'];
  const { prefs, levels, update } = usePrefs(course.id);
  const { bestOf, submit } = useBests(course.id);
  const { all, save: saveProgress } = useProgress();
  const progress = all && all[course.id];
  const save = useCallback((next: Progress) => saveProgress(course.id, next), [saveProgress, course.id]);
  // Os amigos e o lembrete contam a prática dos dois cursos.
  const days = useMemo(() => all && mergeDays(Object.values(all)), [all]);
  const [tab, setTab] = useState<Tab>('path');
  const [screen, setScreen] = useState<Screen>({ name: 'tabs' });
  const best = bestOf(prefs.mode, prefs.level);

  // Os mais novos não veem os amigos e a app deles não fala com o servidor.
  const withFriends = !!settings && canHaveFriends(settings);
  const friends = useFriends(
    days ? Object.values(days).reduce((sum, xp) => sum + xp, 0) : 0,
    days ? currentStreak(days) : 0,
    withFriends && !!days,
    screen.name === 'duelResult' || (screen.name === 'tabs' && tab === 'friends'),
  );
  const duelId = screen.name === 'duel' || screen.name === 'duelResult' ? screen.duel : null;
  const duel = friends.home?.duels.find((d) => d.id === duelId);

  useEffect(loadSounds, []);
  useEffect(() => {
    if (settings) setEffects(settings);
  }, [settings]);

  // Volta a marcar os lembretes quando praticas ou mudas a hora.
  const reminderHour = settings?.reminderHour;
  useEffect(() => {
    if (!days || reminderHour === undefined) return;
    setReminders(reminderHour === null ? [] : reminderPlan(days, reminderHour));
  }, [days, reminderHour]);

  const turnOnReminder = async (hour: number) => {
    const allowed = await allowReminders().catch(() => false);
    changeSettings({ reminderAsked: true, reminderHour: allowed ? hour : null });
    return allowed;
  };

  const chooseCourse = (id: CourseId) => {
    setTab('path');
    changeSettings({ course: id });
  };

  const goToTabs = useCallback(() => setScreen({ name: 'tabs' }), []);
  // O número muda sempre, para cada tentativa começar do zero.
  const startLesson = (lesson: LessonRef) => setScreen({ name: 'lesson', lesson, attempt: Date.now() });
  // Na primeira vez, a Faísca ensina o truque da lição. Depois só se se pedir.
  const openLesson = (lesson: LessonRef) => {
    const isNew = progress && !(lessonId(lesson) in progress.done);
    if (isNew && trickFor(course.id, lesson)) setScreen({ name: 'trick', lesson });
    else startLesson(lesson);
  };
  const startGame = () => setScreen({ name: 'game', round: Date.now() });

  const finishLesson = (lesson: LessonRef, stats: LessonStats) => {
    if (!progress) return;
    const { progress: next, reward } = completeLesson(progress, course, lesson, stats);
    save(next);
    play('win');
    setScreen({ name: 'reward', lesson, stats, reward });
  };

  const takeChest = (unit: number) => {
    if (!progress) return 0;
    const { progress: next, xp } = openChest(progress, unit);
    save(next);
    if (xp) play('chest');
    return xp;
  };

  const finishGame = useCallback(
    (result: RoundResult) => {
      if (!progress) return;
      const isNewRecord = submit(prefs.mode, prefs.level, result.score);
      const { progress: next, xp } = completeTraining(progress, result);
      save(next);
      play('win');
      setScreen({ name: 'result', result, isNewRecord, xp });
    },
    [submit, save, progress, prefs.mode, prefs.level],
  );

  const finishDuel = async (id: string, answers: Answers, ms: number, correct: number) => {
    await friends.finish(id, answers, ms);
    if (!progress) return;
    // Uma disputa conta como um treino: 1 XP por conta certa e mais um dia de ofensiva.
    const { progress: next, xp } = completeTraining(progress, { correct, missed: answers.length - correct });
    save(next);
    play('win');
    setScreen({ name: 'duelResult', duel: id, xp });
  };
  const waiting = withFriends && friends.home ? friends.home.requests.length + friends.home.duels.filter(myTurn).length : 0;

  const afterReward = (reward: Reward) => {
    if (reward.finished) {
      play('chest');
      setScreen({ name: 'diploma' });
    } else if (REMINDERS && !settings?.reminderAsked) setScreen({ name: 'reminder' });
    else goToTabs();
  };

  const drawn = fontsReady || fontError;
  const asking = settings && drawn && (settings.age === null ? 'age' : !chosen ? 'course' : null);
  const ready = progress && settings && drawn && !asking;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.page, { backgroundColor: t.bg }]}>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        {asking && (
          <View style={styles.column}>
            {asking === 'age' ? (
              <AgeScreen onAnswer={(age) => changeSettings({ age, ageOn: dayKey() })} />
            ) : (
              <CourseScreen onChoose={chooseCourse} />
            )}
          </View>
        )}
        {ready && (
          <View style={styles.column}>
            {screen.name === 'tabs' && (
              <>
                <View style={styles.fill}>
                  {tab === 'path' && (
                    <PathScreen
                      course={course}
                      progress={progress}
                      onStart={openLesson}
                      onTrick={(lesson) => setScreen({ name: 'trick', lesson })}
                      onOpenChest={takeChest}
                      onSeeDiploma={() => setScreen({ name: 'diploma' })}
                    />
                  )}
                  {tab === 'training' && (
                    <HomeScreen
                      mode={prefs.mode}
                      level={prefs.level}
                      levels={levels}
                      best={best}
                      onChange={update}
                      onPlay={startGame}
                      onFamily={() => setScreen({ name: 'family' })}
                    />
                  )}
                  {tab === 'friends' && (
                    <FriendsScreen
                      friends={friends}
                      onPlay={(id) => setScreen({ name: 'duel', duel: id })}
                      onSee={(id) => setScreen({ name: 'duelResult', duel: id, xp: 0 })}
                    />
                  )}
                  {tab === 'profile' && (
                    <ProfileScreen course={course} progress={progress}>
                      <SettingsPanel
                        course={course.id}
                        onCourse={chooseCourse}
                        settings={settings}
                        onChange={changeSettings}
                        onReminder={turnOnReminder}
                      />
                    </ProfileScreen>
                  )}
                </View>
                <TabBar tab={tab} onChange={setTab} waiting={waiting} friends={withFriends} />
              </>
            )}
            {screen.name === 'trick' && (
              <TrickScreen
                trick={trickFor(course.id, screen.lesson)!}
                onStart={() => startLesson(screen.lesson)}
                onQuit={goToTabs}
              />
            )}
            {screen.name === 'lesson' && (
              <LessonScreen
                key={screen.attempt}
                course={course}
                lesson={screen.lesson}
                onFinish={(stats) => finishLesson(screen.lesson, stats)}
                onQuit={goToTabs}
                onRetry={() => startLesson(screen.lesson)}
              />
            )}
            {screen.name === 'reward' && (
              <RewardScreen
                reward={screen.reward}
                stats={screen.stats}
                challenge={isChallenge(screen.lesson)}
                onContinue={() => afterReward(screen.reward)}
              />
            )}
            {screen.name === 'diploma' && (
              <DiplomaScreen
                course={course}
                progress={progress}
                onClose={goToTabs}
                onNext={() => {
                  chooseCourse('endless');
                  goToTabs();
                }}
              />
            )}
            {screen.name === 'reminder' && (
              <ReminderScreen
                onAccept={(hour) => turnOnReminder(hour).then(goToTabs)}
                onSkip={() => {
                  changeSettings({ reminderAsked: true });
                  goToTabs();
                }}
              />
            )}
            {screen.name === 'family' && (
              <FamilyScreen
                level={prefs.level}
                onFinish={(score) => {
                  // Conta como um treino para o dono do telemóvel.
                  const { progress: next, xp } = completeTraining(progress, score);
                  save(next);
                  play('win');
                  return xp;
                }}
                onClose={goToTabs}
              />
            )}
            {screen.name === 'game' && (
              <GameScreen key={screen.round} mode={prefs.mode} level={prefs.level} onFinish={finishGame} onQuit={goToTabs} />
            )}
            {screen.name === 'duel' && duel && (
              <DuelScreen
                key={duel.id}
                duel={duel}
                onStart={() => friends.start(duel.id)}
                onFinish={(answers, ms, correct) => finishDuel(duel.id, answers, ms, correct)}
                onQuit={goToTabs}
              />
            )}
            {screen.name === 'duelResult' && duel && friends.home && (
              <DuelResultScreen duel={duel} myName={friends.home.me.name} xp={screen.xp} onContinue={goToTabs} />
            )}
            {duelId && !duel && (
              // O amigo foi removido, ou apagou a conta, a meio da disputa.
              <DuelGone onContinue={goToTabs} />
            )}
            {screen.name === 'result' && (
              <ResultScreen
                result={screen.result}
                isNewRecord={screen.isNewRecord}
                xp={screen.xp}
                best={best}
                mode={prefs.mode}
                level={levels.find((l) => l.id === prefs.level)!.title}
                onReplay={startGame}
                onMenu={goToTabs}
              />
            )}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function DuelGone({ onContinue }: { onContinue: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.gone}>
      <Text style={[styles.goneText, { color: t.ink }]}>Esta disputa já não existe.</Text>
      <Button title="Voltar" onPress={onContinue} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // Em ecrãs largos (web, tablet) a app fica com a largura de um telemóvel.
  column: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  fill: { flex: 1 },
  gone: { flex: 1, justifyContent: 'center', padding: 20, gap: 20 },
  goneText: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
});
