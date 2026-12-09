import type { QuickPhrase } from '../types';

export const QUICK_PHRASES: QuickPhrase[] = [
  {
    id: 'help',
    label: 'Help',
    spokenText: {
      'en-IN': 'Please help me.',
      'hi-IN': 'कृपया मेरी मदद करें।',
      'en-US': 'Please help me.',
    },
    category: 'emergency',
    urgent: true,
  },
  {
    id: 'doctor',
    label: 'Doctor',
    spokenText: {
      'en-IN': 'I need a doctor.',
      'hi-IN': 'मुझे डॉक्टर की ज़रूरत है।',
      'en-US': 'I need a doctor.',
    },
    category: 'medical',
    urgent: true,
  },
  {
    id: 'pain',
    label: 'Pain',
    spokenText: {
      'en-IN': 'I am in pain.',
      'hi-IN': 'मुझे दर्द हो रहा है।',
      'en-US': 'I am in pain.',
    },
    category: 'medical',
  },
  {
    id: 'water',
    label: 'Water',
    spokenText: {
      'en-IN': 'I need some water, please.',
      'hi-IN': 'कृपया मुझे थोड़ा पानी दें।',
      'en-US': 'I need some water, please.',
    },
    category: 'daily',
  },
  {
    id: 'medicine',
    label: 'Medicine',
    spokenText: {
      'en-IN': 'I need my medicine.',
      'hi-IN': 'मुझे मेरी दवाई चाहिए।',
      'en-US': 'I need my medicine.',
    },
    category: 'medical',
  },
  {
    id: 'thank-you',
    label: 'Thank You',
    spokenText: {
      'en-IN': 'Thank you very much.',
      'hi-IN': 'बहुत बहुत धन्यवाद।',
      'en-US': 'Thank you very much.',
    },
    category: 'daily',
  },
  {
    id: 'yes',
    label: 'Yes',
    spokenText: {
      'en-IN': 'Yes.',
      'hi-IN': 'हाँ।',
      'en-US': 'Yes.',
    },
    category: 'daily',
  },
  {
    id: 'no',
    label: 'No',
    spokenText: {
      'en-IN': 'No.',
      'hi-IN': 'नहीं।',
      'en-US': 'No.',
    },
    category: 'daily',
  },
];
