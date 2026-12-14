import { getCountries, getCountryCallingCode } from 'libphonenumber-js'

export type AuthLanguage = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'mr' | 'bn'

export const authLanguages: { code: AuthLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'mr', label: 'मराठी' },
  { code: 'bn', label: 'বাংলা' },
]

export const authText = (language: AuthLanguage) => ({
  en: { welcome: 'WELCOME TO KALAHUB', login: 'Login to continue', phonePrompt: 'Enter your mobile number to receive a secure OTP.', mobile: 'Mobile number', getOtp: 'Get OTP', google: 'Continue with Google', or: 'OR', emailInstead: 'Continue with email instead', email: 'Email address', password: 'Password', signIn: 'Sign in', create: 'Create account', newAccount: 'New to Kalahub? Create an account', existingAccount: 'Already have an account? Sign in', verify: 'Enter your OTP', verifyPrompt: 'A 6-digit OTP was sent to', otp: '6-digit OTP', verifyOtp: 'Verify OTP', changeNumber: 'Change mobile number', language: 'Language' },
  hi: { welcome: 'कलाहब में आपका स्वागत है', login: 'जारी रखने के लिए लॉगिन करें', phonePrompt: 'सुरक्षित OTP पाने के लिए मोबाइल नंबर डालें।', mobile: 'मोबाइल नंबर', getOtp: 'OTP प्राप्त करें', google: 'Google से जारी रखें', or: 'या', emailInstead: 'ईमेल से जारी रखें', email: 'ईमेल पता', password: 'पासवर्ड', signIn: 'साइन इन', create: 'खाता बनाएं', newAccount: 'कलाहब पर नए हैं? खाता बनाएं', existingAccount: 'पहले से खाता है? साइन इन करें', verify: 'OTP डालें', verifyPrompt: '6 अंकों का OTP भेजा गया', otp: '6 अंकों का OTP', verifyOtp: 'OTP सत्यापित करें', changeNumber: 'मोबाइल नंबर बदलें', language: 'भाषा' },
  ta: { welcome: 'கலகப்-க்கு வரவேற்கிறோம்', login: 'தொடர உள்நுழையவும்', phonePrompt: 'பாதுகாப்பான OTP பெற உங்கள் மொபைல் எண்ணை உள்ளிடவும்.', mobile: 'மொபைல் எண்', getOtp: 'OTP பெறுக', google: 'Google மூலம் தொடரவும்', or: 'அல்லது', emailInstead: 'மின்னஞ்சல் மூலம் தொடரவும்', email: 'மின்னஞ்சல் முகவரி', password: 'கடவுச்சொல்', signIn: 'உள்நுழையவும்', create: 'கணக்கை உருவாக்கவும்', newAccount: 'புதியவரா? கணக்கை உருவாக்கவும்', existingAccount: 'கணக்கு உள்ளதா? உள்நுழையவும்', verify: 'OTP-யை உள்ளிடவும்', verifyPrompt: '6 இலக்க OTP அனுப்பப்பட்டது', otp: '6 இலக்க OTP', verifyOtp: 'OTP சரிபார்க்கவும்', changeNumber: 'மொபைல் எண்ணை மாற்றவும்', language: 'மொழி' },
  te: { welcome: 'కలాహబ్‌కు స్వాగతం', login: 'కొనసాగడానికి లాగిన్ చేయండి', phonePrompt: 'సురక్షిత OTP పొందడానికి మొబైల్ నంబర్ నమోదు చేయండి.', mobile: 'మొబైల్ నంబర్', getOtp: 'OTP పొందండి', google: 'Googleతో కొనసాగండి', or: 'లేదా', emailInstead: 'ఈమెయిల్‌తో కొనసాగండి', email: 'ఈమెయిల్ చిరునామా', password: 'పాస్‌వర్డ్', signIn: 'సైన్ ఇన్', create: 'ఖాతా సృష్టించండి', newAccount: 'కొత్తవారా? ఖాతా సృష్టించండి', existingAccount: 'ఖాతా ఉందా? సైన్ ఇన్ చేయండి', verify: 'OTP నమోదు చేయండి', verifyPrompt: '6 అంకెల OTP పంపబడింది', otp: '6 అంకెల OTP', verifyOtp: 'OTP ధృవీకరించండి', changeNumber: 'మొబైల్ నంబర్ మార్చండి', language: 'భాష' },
  kn: { welcome: 'ಕಲಾಹಬ್‌ಗೆ ಸ್ವಾಗತ', login: 'ಮುಂದುವರಿಸಲು ಲಾಗಿನ್ ಮಾಡಿ', phonePrompt: 'ಸುರಕ್ಷಿತ OTP ಪಡೆಯಲು ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.', mobile: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ', getOtp: 'OTP ಪಡೆಯಿರಿ', google: 'Google ಮೂಲಕ ಮುಂದುವರಿಸಿ', or: 'ಅಥವಾ', emailInstead: 'ಇಮೇಲ್ ಮೂಲಕ ಮುಂದುವರಿಸಿ', email: 'ಇಮೇಲ್ ವಿಳಾಸ', password: 'ಪಾಸ್‌ವರ್ಡ್', signIn: 'ಸೈನ್ ಇನ್', create: 'ಖಾತೆ ರಚಿಸಿ', newAccount: 'ಹೊಸಬರೇ? ಖಾತೆ ರಚಿಸಿ', existingAccount: 'ಖಾತೆ ಇದೆಯೇ? ಸೈನ್ ಇನ್ ಮಾಡಿ', verify: 'OTP ನಮೂದಿಸಿ', verifyPrompt: '6 ಅಂಕಿಯ OTP ಕಳುಹಿಸಲಾಗಿದೆ', otp: '6 ಅಂಕಿಯ OTP', verifyOtp: 'OTP ಪರಿಶೀಲಿಸಿ', changeNumber: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಬದಲಿಸಿ', language: 'ಭಾಷೆ' },
  ml: { welcome: 'കളഹബിലേക്ക് സ്വാഗതം', login: 'തുടരാൻ ലോഗിൻ ചെയ്യുക', phonePrompt: 'സുരക്ഷിത OTP ലഭിക്കാൻ മൊബൈൽ നമ്പർ നൽകുക.', mobile: 'മൊബൈൽ നമ്പർ', getOtp: 'OTP നേടുക', google: 'Google ഉപയോഗിച്ച് തുടരുക', or: 'അല്ലെങ്കിൽ', emailInstead: 'ഇമെയിൽ ഉപയോഗിച്ച് തുടരുക', email: 'ഇമെയിൽ വിലാസം', password: 'പാസ്‌വേഡ്', signIn: 'സൈൻ ഇൻ', create: 'അക്കൗണ്ട് സൃഷ്ടിക്കുക', newAccount: 'പുതിയവരാണോ? അക്കൗണ്ട് സൃഷ്ടിക്കുക', existingAccount: 'അക്കൗണ്ട് ഉണ്ടോ? സൈൻ ഇൻ', verify: 'OTP നൽകുക', verifyPrompt: '6 അക്ക OTP അയച്ചു', otp: '6 അക്ക OTP', verifyOtp: 'OTP പരിശോധിക്കുക', changeNumber: 'മൊബൈൽ നമ്പർ മാറ്റുക', language: 'ഭാഷ' },
  mr: { welcome: 'कलाहबमध्ये स्वागत आहे', login: 'पुढे जाण्यासाठी लॉगिन करा', phonePrompt: 'सुरक्षित OTP मिळवण्यासाठी मोबाइल नंबर टाका.', mobile: 'मोबाइल नंबर', getOtp: 'OTP मिळवा', google: 'Google सह सुरू ठेवा', or: 'किंवा', emailInstead: 'ईमेलसह सुरू ठेवा', email: 'ईमेल पत्ता', password: 'पासवर्ड', signIn: 'साइन इन', create: 'खाते तयार करा', newAccount: 'नवीन आहात? खाते तयार करा', existingAccount: 'खाते आहे? साइन इन करा', verify: 'OTP टाका', verifyPrompt: '6 अंकी OTP पाठवला', otp: '6 अंकी OTP', verifyOtp: 'OTP सत्यापित करा', changeNumber: 'मोबाइल नंबर बदला', language: 'भाषा' },
  bn: { welcome: 'কালাহাবে স্বাগতম', login: 'চালিয়ে যেতে লগইন করুন', phonePrompt: 'নিরাপদ OTP পেতে মোবাইল নম্বর দিন।', mobile: 'মোবাইল নম্বর', getOtp: 'OTP নিন', google: 'Google দিয়ে চালিয়ে যান', or: 'অথবা', emailInstead: 'ইমেইল দিয়ে চালিয়ে যান', email: 'ইমেইল ঠিকানা', password: 'পাসওয়ার্ড', signIn: 'সাইন ইন', create: 'অ্যাকাউন্ট তৈরি করুন', newAccount: 'নতুন? অ্যাকাউন্ট তৈরি করুন', existingAccount: 'অ্যাকাউন্ট আছে? সাইন ইন করুন', verify: 'OTP দিন', verifyPrompt: '6 অঙ্কের OTP পাঠানো হয়েছে', otp: '6 অঙ্কের OTP', verifyOtp: 'OTP যাচাই করুন', changeNumber: 'মোবাইল নম্বর বদলান', language: 'ভাষা' },
})[language]

export type AuthCountry = { code: string; callingCode: string; name: string }
const countryNames = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames(['en'], { type: 'region' })
  : null
export const authCountries: AuthCountry[] = getCountries()
  .map((code) => ({ code, callingCode: getCountryCallingCode(code), name: countryNames?.of(code) ?? code }))
  .sort((left, right) => left.name.localeCompare(right.name))
