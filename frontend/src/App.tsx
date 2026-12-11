import { AppProvider } from './context/AppContext';
import { useApp } from './hooks/useApp';
import { AlertDetectedPage } from './pages/AlertDetected/AlertDetectedPage';
import { AlertModePage } from './pages/AlertMode/AlertModePage';
import { HomePage } from './pages/Home/HomePage';
import { QuickPhrasesPage } from './pages/QuickPhrases/QuickPhrasesPage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { SignToSpeechPage } from './pages/SignToSpeech/SignToSpeechPage';
import { SpeechToTextPage } from './pages/SpeechToText/SpeechToTextPage';
import { SplashPage } from './pages/Splash/SplashPage';
import { TalkModePage } from './pages/TalkMode/TalkModePage';
import { TypeToTalkPage } from './pages/TypeToTalk/TypeToTalkPage';

function ScreenRouter() {
  const { screen } = useApp();

  switch (screen) {
    case 'splash':
      return <SplashPage />;
    case 'home':
      return <HomePage />;
    case 'talk-mode':
      return <TalkModePage />;
    case 'sign-to-speech':
      return <SignToSpeechPage />;
    case 'speech-to-text':
      return <SpeechToTextPage />;
    case 'quick-phrases':
      return <QuickPhrasesPage />;
    case 'type-to-talk':
      return <TypeToTalkPage />;
    case 'alert-mode':
      return <AlertModePage />;
    case 'alert-detected':
      return <AlertDetectedPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <HomePage />;
  }
}

export function App() {
  return (
    <AppProvider>
      <ScreenRouter />
    </AppProvider>
  );
}

export default App;
