import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './src/components/Button';
import { TabBar, type Tab } from './src/components/TabBar';
import { Text } from './src/components/Text';
import { isChallenge, type LessonRef } from './src/course';
import { myTurn, useFriends, type Answers } from './src/friends';
import type { RoundResult } from './src/game';
import { completeLesson, completeTraining, currentStreak, openChest, totalXp, type LessonStats, type Reward } from './src/progress';
import { DuelResultScreen } from './src/screens/DuelResultScreen';
import { DuelScreen } from './src/screens/DuelScreen';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LessonScreen } from './src/screens/LessonScreen';
import { PathScreen } from './src/screens/PathScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ResultScreen } from './src/screens/ResultScreen';
import { RewardScreen } from './src/screens/RewardScreen';
import { bestKey, useBests, usePrefs, useProgress } from './src/storage';
import { useTheme } from './src/theme';

type Screen =
  | { name: 'tabs' }
  | { name: 'lesson'; lesson: LessonRef; attempt: number }
  | { name: 'reward'; lesson: LessonRef; stats: LessonStats; reward: Reward }
  | { name: 'game'; round: number }
  | { name: 'result'; result: RoundResult; isNewRecord: boolean; xp: number }
  | { name: 'duel'; duel: string }
  | { name: 'duelResult'; duel: string; xp: number };

export default function App() {
  const t = useTheme();
  const [fontsReady, fontError] = useFonts({ Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black });
  const { prefs, update } = usePrefs();
  const { bests, submit } = useBests();
  const { progress, save } = useProgress();
  const [tab, setTab] = useState<Tab>('path');
  const [screen, setScreen] = useState<Screen>({ name: 'tabs' });
  const best = bests[bestKey(prefs.mode, prefs.level)] ?? 0;

  const friends = useFriends(
    progress ? totalXp(progress) : 0,
    progress ? currentStreak(progress.days) : 0,
    screen.name === 'duelResult' || (screen.name === 'tabs' && tab === 'friends'),
  );
  const duelId = screen.name === 'duel' || screen.name === 'duelResult' ? screen.duel : null;
  const duel = friends.home?.duels.find((d) => d.id === duelId);

  const goToTabs = useCallback(() => setScreen({ name: 'tabs' }), []);
  // O número muda sempre, para cada tentativa começar do zero.
  const startLesson = (lesson: LessonRef) => setScreen({ name: 'lesson', lesson, attempt: Date.now() });
  const startGame = () => setScreen({ name: 'game', round: Date.now() });

  const finishLesson = (lesson: LessonRef, stats: LessonStats) => {
    if (!progress) return;
    const { progress: next, reward } = completeLesson(progress, lesson, stats);
    save(next);
    setScreen({ name: 'reward', lesson, stats, reward });
  };

  const takeChest = (unit: number) => {
    if (!progress) return 0;
    const { progress: next, xp } = openChest(progress, unit);
    save(next);
    return xp;
  };

  const finishGame = useCallback(
    (result: RoundResult) => {
      if (!progress) return;
      const isNewRecord = submit(prefs.mode, prefs.level, result.score);
      const { progress: next, xp } = completeTraining(progress, result);
      save(next);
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
    setScreen({ name: 'duelResult', duel: id, xp });
  };
  const waiting = friends.home ? friends.home.requests.length + friends.home.duels.filter(myTurn).length : 0;

  const ready = progress && (fontsReady || fontError);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.page, { backgroundColor: t.bg }]}>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        {ready && (
          <View style={styles.column}>
            {screen.name === 'tabs' && (
              <>
                <View style={styles.fill}>
                  {tab === 'path' && <PathScreen progress={progress} onStart={startLesson} onOpenChest={takeChest} />}
                  {tab === 'training' && (
                    <HomeScreen mode={prefs.mode} level={prefs.level} best={best} onChange={update} onPlay={startGame} />
                  )}
                  {tab === 'friends' && (
                    <FriendsScreen
                      friends={friends}
                      onPlay={(id) => setScreen({ name: 'duel', duel: id })}
                      onSee={(id) => setScreen({ name: 'duelResult', duel: id, xp: 0 })}
                    />
                  )}
                  {tab === 'profile' && <ProfileScreen progress={progress} />}
                </View>
                <TabBar tab={tab} onChange={setTab} waiting={waiting} />
              </>
            )}
            {screen.name === 'lesson' && (
              <LessonScreen
                key={screen.attempt}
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
                onContinue={goToTabs}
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
                level={prefs.level}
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
