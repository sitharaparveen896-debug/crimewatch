import type { CallKey, LinkKey } from "@/lib/assistant/types";

/**
 * The assistant's prepared advice. It answers when no Claude key is set, when
 * Claude fails, and always for urgent questions, where a second of waiting
 * matters. Every text needs a translation in lib/i18n/translations.
 */
export interface Topic {
  id: string;
  /** Words in English, Malayalam, Tamil and Hindi that point to this topic. */
  words: RegExp;
  urgent?: boolean;
  /** Report category that belongs to it, to look up what was reported in the area. */
  category?: string;
  /** The question that leads here, offered as a button. */
  ask?: string;
  intro: string;
  steps: string[];
  avoid?: string[];
  calls?: CallKey[];
  links?: LinkKey[];
  next: string[];
}

const BUSY_PLACE = "Go to a busy, well-lit place such as a shop, hotel or hospital.";
const LIVE_LOCATION = "When travelling late, share your live location with a trusted contact and choose well-lit, busy routes.";
const SPEED_DIAL = "Save 112 and the women's helpline 1091 on speed dial. Many phones also support an SOS shortcut — set it up today.";
const NUMBER_PLATE = "Check the number plate before you get into an auto or taxi, and sit in the back.";
const AGREE_PRICE = "For guides, autos and services, agree the price before starting to avoid disputes.";
const NO_FIGHT = "Do not fight over a phone or bag. Your safety comes first.";
const NOT_HOME = "Do not go home or into a quiet street while someone is behind you.";
const LEAVE = "If a place or situation feels unsafe, leave and move to a public, staffed location.";
const HELP_POINTS = "Note police aid posts, hospitals and staffed counters near places you visit often.";
const CROWDS = "Keep bags zipped and in front of you in crowds, avoid displaying phones near road edges, and lock two-wheelers with a disc lock.";
const LIGHT_CLOTHES = "Wear light-coloured clothing when walking at night and use pedestrian crossings.";

/** The order decides when two topics fit equally well, so urgent ones come first. */
export const TOPICS: Topic[] = [
  {
    id: "crisis",
    words: /\b(suicid\w*|kill myself|end my life|want to die|self.?harm)\b|ആത്മഹത്യ|മരിക്കണം|தற்கொலை|சாக வேண்டும்|आत्महत्या|मरना चाहत/giu,
    urgent: true,
    intro: "You are not alone. Please talk to someone now.",
    steps: ["Call Tele-MANAS on 14416. It is free and open day and night.", "Stay with someone you trust, or call them and tell them how you feel.", "If you are in danger right now, call 112."],
    calls: ["mind", "police"],
    next: ["numbers"],
  },
  {
    id: "followed",
    words: /\b(follow(s|ed|ing)? me|someone (is )?follow\w*|being followed|stalk\w*)\b|പിന്തുടര|പിന്തുടർ|പിന്നാലെ|பின்தொடர|பின்னால்|पीछा|पीछे/giu,
    urgent: true,
    category: "harassment",
    ask: "What should I do if someone follows me?",
    intro: "Stay where other people are, and call 112 if you feel threatened.",
    steps: ["Cross the road or change direction to see if the person still follows.", BUSY_PLACE, "Call someone you trust, tell them where you are and stay on the line."],
    avoid: [NOT_HOME],
    calls: ["police", "women"],
    next: ["night", "harassment", "taxi"],
  },
  {
    id: "medical",
    words: /\b(accidents?|injur\w*|ambulance|bleeding|unconscious|heart attack|not breathing)\b|അപകടം|പരിക്ക|ആംബുലൻസ്|രക്തം|விபத்து|காயம்|ஆம்புலன்ஸ்|दुर्घटना|घायल|एम्बुलेंस|चोट/giu,
    urgent: true,
    category: "traffic-safety",
    intro: "Call 112 and ask for an ambulance.",
    steps: ["Make sure the place is safe for you before you help.", "Say exactly where you are, name a landmark and say how many people are hurt.", "Stay with the person until help arrives."],
    avoid: ["Do not move an injured person unless they are in danger where they are."],
    calls: ["police"],
    next: ["traffic", "numbers"],
  },
  {
    id: "danger",
    words: /\b(in danger|(?<!heart )attack(s|ed|ing)?|help me|save me|threat\w*|knife|weapons?|guns?|being (robbed|beaten)|kidnap\w*)\b|രക്ഷിക്ക|ആക്രമി|ഭീഷണി|അപകടത്തില|തട്ടിക്കൊണ്ട|காப்பாற்ற|தாக்க|மிரட்ட|ஆபத்தில்|बचाओ|हमला|धमकी|खतरे में|ख़तरे में/giu,
    urgent: true,
    intro: "If you are in danger, call 112 now.",
    steps: [BUSY_PLACE, "Call out loudly for help. People nearby can step in and be witnesses.", "Send your live location to someone you trust."],
    avoid: [NO_FIGHT, NOT_HOME],
    calls: ["police", "women"],
    next: ["followed", "stolen", "numbers"],
  },
  {
    id: "fraud",
    words: /\b(fraud\w*|scam\w*|otp|upi|cyber\w*|phish\w*|hack\w*|bank|online|digital arrest|lost money)\b|തട്ടിപ്പ|ഒ\.?ടി\.?പി|സൈബർ|പണം|மோசடி|ஓடிபி|சைபர்|பணம்|ठगी|ठग|धोखा|ओटीपी|साइबर|पैसे/giu,
    category: "cybercrime",
    ask: "I lost money to an online fraud. What now?",
    intro: "Act fast. The first hours matter most.",
    steps: [
      "Call 1930 or file at cybercrime.gov.in within the first hours — quick reporting improves the chance of freezing funds.",
      "Call your bank and ask it to block the card, account or UPI.",
      "Keep screenshots, phone numbers and payment details as proof.",
      "No bank, courier or police officer will ever ask for your OTP, UPI PIN or password.",
    ],
    avoid: ["Do not pay more money to get your money back."],
    calls: ["cyber", "police"],
    next: ["stolen", "numbers", "report"],
  },
  {
    id: "stolen",
    words: /\b(stolen|stole|snatched|robbed|lost my|lost phone|missing (phone|bag|wallet))\b|മോഷണം പോയി|നഷ്ടപ്പെട്ട|മോഷ്ടിച്ച|കളഞ്ഞുപോയ|திருடப்பட்ட|திருடிவிட்ட|திருட்டு போ|தொலைந்|चोरी हो|चोरी हुआ|खो गय|छीन/giu,
    category: "theft-robbery",
    ask: "My phone was stolen. What should I do?",
    intro: "Get to a safe place first, then report it.",
    steps: [
      "Report it at the nearest police station and keep a copy of the complaint.",
      "Ask your mobile operator to block the SIM, and log out of your accounts from another device.",
      "Block a lost or stolen phone on the government's Sanchar Saathi website.",
      "Call your bank if cards or payment apps were in it.",
    ],
    avoid: [NO_FIGHT],
    calls: ["police", "cyber"],
    next: ["theft", "fraud", "report"],
  },
  {
    id: "drugs",
    words: /\b(drugs?|narcotics?|mdma|ganja|cannabis|dealers?|dealing)\b|മയക്കുമരുന്ന|ലഹരി|കഞ്ചാവ|போதை|கஞ்சா|नशा|नशे|नशील|ड्रग|गांजा/giu,
    category: "drug-trafficking",
    ask: "What should I do if I see drug dealing?",
    intro: "Keep your distance and let the police deal with it.",
    steps: [
      "Note the place and the time, and tell the police on 112 once you are safe.",
      "Do not agree to carry parcels or bags for strangers, even for payment. You may be held responsible for the contents.",
      "Open conversations with teenagers about peer pressure and substances reduce risk. Counselling support is available through school and district programmes.",
    ],
    avoid: ["Do not follow, film or confront the people involved."],
    calls: ["police"],
    links: ["report"],
    next: ["report", "children", "area"],
  },
  {
    id: "trafficking",
    words: /\b(traffick\w*|job offers?|jobs?|recruit\w*|passport|abroad|held against)\b|മനുഷ്യക്കടത്ത|ജോലി|പാസ്‌?പോർട്ട|கடத்தல்|வேலை|பாஸ்போர்ட்|तस्करी|नौकरी|पासपोर्ट/giu,
    category: "human-trafficking",
    intro: "Be careful with offers that sound too good to be true.",
    steps: [
      "Check that overseas recruiters are registered with the official emigration authorities. Never hand over your passport to an agent.",
      "Someone who seems controlled by another person, lacks their own ID, or cannot move freely may need help. Call 112 instead of intervening yourself.",
    ],
    calls: ["police", "women"],
    next: ["report", "numbers"],
  },
  {
    id: "harassment",
    words: /\b(harass\w*|molest\w*|grop\w*|eve.?teas\w*|abus\w*|touch(ed|ing|es)? me|domestic|violence|wom[ae]n|girls?)\b|ഉപദ്രവ|ശല്യം ചെയ്|സ്ത്രീ|പീഡന|தொல்லை|பெண்|துன்புறுத்|छेड़|उत्पीड़न|महिला|औरत/giu,
    category: "harassment",
    ask: "How do I deal with harassment?",
    intro: "It is not your fault, and you can ask for help.",
    steps: [
      "Move towards other people and say loudly that you want the person to stop.",
      "Call 1091 or 112. You can ask to speak to a woman officer.",
      "Write down the time, the place and what happened while you remember it.",
      SPEED_DIAL,
    ],
    calls: ["women", "police"],
    links: ["report"],
    next: ["followed", "night", "report"],
  },
  {
    id: "children",
    words: /\b(child(ren)?|kids?|son|daughter|teen\w*|school|baby)\b|കുട്ടി|മകൻ|മകൾ|സ്കൂൾ|குழந்தை|பிள்ளை|மகன்|மகள்|பள்ளி|बच्च|बेटा|बेटी|स्कूल/giu,
    ask: "How do I keep children safe?",
    intro: "Children are safest when they know whom to ask for help.",
    steps: [
      "Teach children your phone number and the number 112.",
      "Agree on a meeting place before you go into a crowd.",
      "Tell them they can always say no to a stranger and come to you at once.",
      "If a child is missing, call 112 straight away. Do not wait.",
    ],
    calls: ["child", "police"],
    next: ["theft", "traffic", "numbers"],
  },
  {
    id: "home",
    words: /\b(home|house|flat|break.?in|burgl\w*|locks?|neighbou?rs?)\b|വീട|വീട്ട|വാതിൽ|வீடு|வீட்ட|பூட்ட|घर|ताला/giu,
    category: "theft-robbery",
    ask: "How do I protect my home?",
    intro: "Simple steps make a home harder to break into.",
    steps: [
      "Lock doors and windows, even when you go out for a short time.",
      "Ask a neighbour you trust to watch the house when you travel, and post travel photos only after you are back.",
      "Check the identity card of delivery and repair staff before you let them in.",
    ],
    avoid: ["If you find signs of a break-in, do not go inside. Call 112."],
    calls: ["police"],
    next: ["theft", "area", "report"],
  },
  {
    id: "taxi",
    words: /\b(autos?|taxis?|cabs?|uber|ola|rickshaws?|rides?|drivers?)\b|ഓട്ടോ|ടാക്സി|ആട്ടോ|ஆட்டோ|டாக்ஸி|டாக்சி|ऑटो|टैक्सी/giu,
    category: "public-nuisance",
    ask: "How do I stay safe in an auto or taxi?",
    intro: "Check the ride before you get in.",
    steps: [NUMBER_PLATE, "Share the trip or the number plate with someone you trust.", AGREE_PRICE, "If the driver leaves the route, ask to stop at a busy place and call 112."],
    calls: ["police", "women"],
    next: ["night", "visitor", "followed"],
  },
  {
    id: "night",
    words: /\b(nights?|late|dark|evenings?|alone)\b|രാത്രി|ഒറ്റയ്ക്ക|വൈകി|இரவ|தனியாக|रात|अकेल/giu,
    category: "harassment",
    ask: "How do I travel safely at night?",
    intro: "A few simple habits make night travel safer.",
    steps: [LIVE_LOCATION, NUMBER_PLATE, LIGHT_CLOTHES, SPEED_DIAL],
    avoid: ["Avoid shortcuts through empty lanes, parks and waterfronts after dark."],
    calls: ["police", "women"],
    next: ["followed", "taxi", "area"],
  },
  {
    id: "theft",
    words: /\b(theft|thie(f|ves)|pick.?pocket\w*|snatch(ing|ers?)?|robber\w*|crowd\w*|steal\w*|bus|metro|market)\b|മോഷണ|കള്ളന|തിരക്ക|திருட்ட|திருடர்|கூட்ட|चोरी|चोर|भीड़|लूट/giu,
    category: "theft-robbery",
    ask: "How do I avoid theft in crowded places?",
    intro: "Most thefts happen in a moment when nobody is looking.",
    steps: [CROWDS, "Hold phones on the side away from traffic and avoid using them at road edges.", "Use a disc lock in addition to the steering lock and park in lit, busy spots."],
    avoid: [NO_FIGHT],
    calls: ["police"],
    next: ["stolen", "area", "visitor"],
  },
  {
    id: "visitor",
    words: /\b(tourists?|visitors?|visiting|travell?ers?|foreigners?|sightseeing|guides?|hotels?|beach|trip)\b|വിനോദസഞ്ചാര|സന്ദർശ|ടൂറിസ്റ്റ|சுற்றுலா|பயணி|पर्यटक|घूमने|टूरिस्ट/giu,
    category: "public-nuisance",
    ask: "What should tourists watch out for?",
    intro: "A few habits help visitors avoid trouble.",
    steps: [AGREE_PRICE, "Use licensed guides and buy tickets at official counters.", "Keep a photo of your passport, and carry only the cash you need.", CROWDS],
    calls: ["police"],
    links: ["map"],
    next: ["area", "taxi", "night"],
  },
  {
    id: "nuisance",
    words: /\b(drunk\w*|drunkards?|intoxicated|nuisance|noise|noisy|fights?|fighting|aggressive|gang)\b|മദ്യപ|ബഹളം|ശല്യ|വഴക്ക|குடிகார|குடிபோதை|சத்தம்|சண்டை|शराबी|शराब|शोर|झगड़/giu,
    category: "public-nuisance",
    intro: "Keep away and do not argue.",
    steps: ["Move away from aggressive or intoxicated groups and report to the local police station instead of engaging.", LEAVE],
    calls: ["police"],
    links: ["report"],
    next: ["night", "report", "area"],
  },
  {
    id: "flood",
    words: /\b(rain\w*|flood\w*|monsoon|storms?|cyclone|waterlogg\w*|lightning)\b|മഴ|വെള്ളപ്പൊക്ക|കൊടുങ്കാറ്റ|മിന്നൽ|மழை|வெள்ள|புயல்|மின்னல்|बारिश|बाढ़|तूफ़ान|तूफान|बिजली/giu,
    ask: "What should I do in heavy rain or a flood?",
    intro: "Stay away from moving water and follow official warnings.",
    steps: ["Move to higher ground early and keep your phone charged.", "Switch off the mains if water comes into the house and you can do it safely.", "Follow the warnings of the district administration and the weather office."],
    avoid: ["Do not walk or drive through flooded roads."],
    calls: ["police"],
    links: ["alerts"],
    next: ["area", "numbers"],
  },
  {
    id: "traffic",
    words: /\b(roads?|traffic|helmets?|bikes?|scooters?|driving|crossing|pedestrians?|speeding)\b|റോഡ|ഗതാഗത|ഹെൽമറ്റ|ബൈക്ക|சாலை|போக்குவரத்து|ஹெல்மெட்|பைக்|सड़क|ट्रैफ|हेलमेट|बाइक/giu,
    category: "traffic-safety",
    ask: "How do I stay safe on the road?",
    intro: "Slow down and make sure others can see you.",
    steps: ["Use marked crossings, wear a helmet and seatbelt, and avoid poorly lit stretches when walking at night.", "Always wear a properly fastened helmet, including pillion riders.", LIGHT_CLOTHES],
    calls: ["police"],
    next: ["flood", "night", "area"],
  },
  {
    id: "report",
    words: /\b(report(s|ing)?|anonymous\w*|track\w*|complain\w*|tracking code)\b|റിപ്പോർട്ട|പരാതി|புகார்|रिपोर्ट|शिकायत/giu,
    ask: "How do I report something safely?",
    intro: "You can report a concern here without giving your name.",
    steps: [
      "Choose a category, say what you saw and where, and send it. A photo is optional.",
      "When sharing a concern, describe what you observed, where and when. Do not name or photograph private individuals.",
      "Save the tracking code to check the status later.",
      "This website is not the police. In an emergency, call 112.",
    ],
    calls: ["police"],
    links: ["report", "track"],
    next: ["numbers", "area"],
  },
  {
    id: "numbers",
    words: /\b(numbers?|helplines?|contacts?|police|emergency|emergencies|call)\b|നമ്പ|ഹെൽപ്പ്|പോലീസ്|പൊലീസ്|அவசர|எண்|காவல்|போலீஸ்|नंबर|हेल्पलाइन|पुलिस|आपात/giu,
    ask: "Which emergency numbers should I save?",
    intro: "Save these numbers in your phone. 112 connects to police, fire and ambulance.",
    steps: [HELP_POINTS],
    calls: ["police", "women", "cyber", "child", "mind"],
    next: ["area", "night", "fraud"],
  },
  {
    id: "area",
    words: /\b(areas?|near me|around me|near ?by|here|location|places?|risks?|risky|dangerous|unsafe|how safe|is it safe|alerts?|happening|avoid)\b|പ്രദേശ|സമീപ|അടുത്ത|ഇവിടെ|സുരക്ഷിത|பகுதி|அருகில்|இங்கே|பாதுகாப்ப|इलाक|आसपास|यहाँ|यहां|सुरक्षित/giu,
    ask: "What are the risks in my area?",
    intro: "",
    steps: [],
    calls: ["police"],
    links: ["map"],
    next: ["night", "theft", "followed"],
  },
  {
    id: "hello",
    words: /^\s*(hi|hello|hey|namaste|thanks?( you)?|ok(ay)?|good (morning|evening))\b|നമസ്കാര|നന്ദി|ഹലോ|வணக்கம்|நன்றி|ஹலோ|नमस्ते|धन्यवाद|शुक्रिया|हैलो/giu,
    intro: "Hello. Ask me about staying safe in Kochi, or choose a question below.",
    steps: [],
    next: ["area", "night", "followed", "fraud"],
  },
];

export const OTHER: Topic = {
  id: "other",
  words: /$^/u,
  intro: "I do not have a prepared answer to that. This general advice helps in most situations, and you can choose a question below.",
  steps: [LEAVE, SPEED_DIAL, HELP_POINTS],
  calls: ["police"],
  next: ["area", "night", "fraud", "report"],
};

export const questionOf = (id: string) => TOPICS.find((t) => t.id === id)?.ask;

/** The topic with the most matching words, or null. */
export function findTopic(question: string): Topic | null {
  let best: Topic | null = null;
  let most = 0;
  for (const t of TOPICS) {
    const hits = new Set([...question.matchAll(t.words)].map((m) => m[0].toLowerCase())).size;
    if (hits > most) {
      best = t;
      most = hits;
    }
  }
  return best;
}
