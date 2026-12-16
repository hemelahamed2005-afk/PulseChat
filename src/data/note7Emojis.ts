export type EmojiCategoryId =
  | 'recent'
  | 'frequent'
  | 'favorites'
  | 'smileys'
  | 'people'
  | 'animals'
  | 'food'
  | 'activity'
  | 'travel'
  | 'objects'
  | 'symbols'
  | 'flags';

export type SkinToneModifier = '' | '🏻' | '🏼' | '🏽' | '🏾' | '🏿';

export interface EmojiEntry {
  char: string;
  name: string;
  keywords: string[];
  category: Exclude<EmojiCategoryId, 'recent' | 'frequent' | 'favorites'>;
  supportsSkinTone?: boolean;
}

export interface StickerEntry {
  id: string;
  label: string;
  emoji: string;
  caption: string;
  bgGradient: string;
  accentColor: string;
}

export type GifCategoryId =
  | 'trending'
  | 'popular'
  | 'funny'
  | 'love'
  | 'reaction'
  | 'anime'
  | 'celebration'
  | 'sad';

export interface GifLoopEntry {
  id: string;
  title: string;
  keywords: string[];
  category: GifCategoryId;
  emoji: string;
  caption: string;
  url: string;
  previewUrl: string;
  animationClass: string;
  bgClass: string;
  source: 'local' | 'giphy' | 'tenor';
  width?: number;
  height?: number;
}

export const SKIN_TONE_OPTIONS: Array<{
  modifier: SkinToneModifier;
  label: string;
  swatchHex: string;
}> = [
  { modifier: '', label: 'Classic Gold', swatchHex: '#FFC82C' },
  { modifier: '🏻', label: 'Light', swatchHex: '#FAD6B8' },
  { modifier: '🏼', label: 'Medium-Light', swatchHex: '#E0AC69' },
  { modifier: '🏽', label: 'Medium', swatchHex: '#C68642' },
  { modifier: '🏾', label: 'Medium-Dark', swatchHex: '#8D5524' },
  { modifier: '🏿', label: 'Dark', swatchHex: '#5C381C' },
];

export const EMOJI_CATEGORIES: Array<{
  id: EmojiCategoryId;
  label: string;
  icon: string;
}> = [
  { id: 'recent', label: 'Recently Used', icon: '🕒' },
  { id: 'frequent', label: 'Frequently Used', icon: '🔥' },
  { id: 'favorites', label: 'Favorites', icon: '⭐' },
  { id: 'smileys', label: 'Smileys & Emotions', icon: '😄' },
  { id: 'people', label: 'People, Body & Family', icon: '👍' },
  { id: 'animals', label: 'Animals & Nature', icon: '🐶' },
  { id: 'food', label: 'Food & Drinks', icon: '🍔' },
  { id: 'activity', label: 'Activities & Sports', icon: '⚽' },
  { id: 'travel', label: 'Travel & Places', icon: '✈️' },
  { id: 'objects', label: 'Objects', icon: '💡' },
  { id: 'symbols', label: 'Symbols', icon: '❤️' },
  { id: 'flags', label: 'Flags', icon: '🇧🇩' },
];

function e(
  char: string,
  name: string,
  category: EmojiEntry['category'],
  keywords: string[] = [],
  supportsSkinTone = false
): EmojiEntry {
  return {
    char,
    name,
    category,
    keywords: [name.toLowerCase(), ...keywords.map((k) => k.toLowerCase())],
    supportsSkinTone,
  };
}

export const NOTE7_EMOJI_CATALOG: EmojiEntry[] = [
  // Smileys & Emotions
  e('😀', 'Grinning Face', 'smileys', ['happy', 'smile', 'joy']),
  e('😃', 'Grinning Face with Big Eyes', 'smileys', ['happy', 'joy']),
  e('😄', 'Grinning Face with Smiling Eyes', 'smileys', ['happy', 'glad']),
  e('😁', 'Beaming Face with Smiling Eyes', 'smileys', ['grin', 'teeth', 'happy']),
  e('😆', 'Grinning Squinting Face', 'smileys', ['haha', 'laugh', 'xd']),
  e('😅', 'Grinning Face with Sweat', 'smileys', ['relief', 'phew', 'nervous']),
  e('🤣', 'Rolling on the Floor Laughing', 'smileys', ['rofl', 'laugh']),
  e('😂', 'Face with Tears of Joy', 'smileys', ['laugh', 'lol', 'funny', 'cry']),
  e('🙂', 'Slightly Smiling Face', 'smileys', ['smile', 'okay']),
  e('🙃', 'Upside-Down Face', 'smileys', ['silly', 'sarcasm']),
  e('😉', 'Winking Face', 'smileys', ['wink', 'flirt']),
  e('😊', 'Smiling Face with Smiling Eyes', 'smileys', ['blush', 'warm', 'sweet']),
  e('😇', 'Smiling Face with Halo', 'smileys', ['angel', 'innocent', 'blessed']),
  e('🥰', 'Smiling Face with Hearts', 'smileys', ['love', 'adore', 'crush']),
  e('😍', 'Smiling Face with Heart-Eyes', 'smileys', ['love', 'crush', 'heart']),
  e('🤩', 'Star-Struck', 'smileys', ['wow', 'star', 'excited']),
  e('😘', 'Face Blowing a Kiss', 'smileys', ['kiss', 'love', 'muah']),
  e('😗', 'Kissing Face', 'smileys', ['kiss']),
  e('😚', 'Kissing Face with Closed Eyes', 'smileys', ['kiss']),
  e('😙', 'Kissing Face with Smiling Eyes', 'smileys', ['kiss']),
  e('😋', 'Face Savoring Food', 'smileys', ['yum', 'tasty']),
  e('😛', 'Face with Tongue', 'smileys', ['tongue', 'playful']),
  e('😜', 'Winking Face with Tongue', 'smileys', ['crazy', 'wink', 'funny']),
  e('🤪', 'Zany Face', 'smileys', ['goofy', 'wild']),
  e('😝', 'Squinting Face with Tongue', 'smileys', ['silly', 'tease']),
  e('🤑', 'Money-Mouth Face', 'smileys', ['rich', 'dollar']),
  e('🤗', 'Hugging Face', 'smileys', ['hug', 'warm', 'care']),
  e('🤭', 'Face with Hand Over Mouth', 'smileys', ['oops', 'giggle']),
  e('🤫', 'Shushing Face', 'smileys', ['quiet', 'secret']),
  e('🤔', 'Thinking Face', 'smileys', ['think', 'hmm', 'wonder']),
  e('🤐', 'Zipper-Mouth Face', 'smileys', ['secret', 'quiet']),
  e('🤨', 'Face with Raised Eyebrow', 'smileys', ['skeptical', 'sus']),
  e('😐', 'Neutral Face', 'smileys', ['meh', 'blank']),
  e('😑', 'Expressionless Face', 'smileys', ['deadpan']),
  e('😶', 'Face Without Mouth', 'smileys', ['silent', 'speechless']),
  e('😏', 'Smirking Face', 'smileys', ['smirk', 'sly']),
  e('😒', 'Unamused Face', 'smileys', ['annoyed']),
  e('🙄', 'Face with Rolling Eyes', 'smileys', ['eyeroll', 'whatever']),
  e('😬', 'Grimacing Face', 'smileys', ['awkward', 'eek']),
  e('🤥', 'Lying Face', 'smileys', ['lie', 'pinocchio']),
  e('😌', 'Relieved Face', 'smileys', ['calm', 'peace']),
  e('😔', 'Pensive Face', 'smileys', ['sad', 'sorry']),
  e('😪', 'Sleepy Face', 'smileys', ['tired', 'sleep']),
  e('🤤', 'Drooling Face', 'smileys', ['hungry', 'yum']),
  e('😴', 'Sleeping Face', 'smileys', ['zzz', 'sleep', 'goodnight']),
  e('😷', 'Face with Medical Mask', 'smileys', ['sick', 'mask']),
  e('🤒', 'Face with Thermometer', 'smileys', ['fever', 'sick']),
  e('🤕', 'Face with Head-Bandage', 'smileys', ['hurt']),
  e('🤢', 'Nauseated Face', 'smileys', ['sick']),
  e('🤮', 'Face Vomiting', 'smileys', ['sick', 'gross']),
  e('🤧', 'Sneezing Face', 'smileys', ['sneeze']),
  e('🥵', 'Hot Face', 'smileys', ['heat', 'sweat']),
  e('🥶', 'Cold Face', 'smileys', ['freeze', 'chill']),
  e('🥴', 'Woozy Face', 'smileys', ['dizzy']),
  e('😵', 'Knocked-Out Face', 'smileys', ['dizzy', 'ko']),
  e('🤯', 'Exploding Head', 'smileys', ['mindblown', 'wow']),
  e('🤠', 'Cowboy Hat Face', 'smileys', ['cowboy', 'yeehaw']),
  e('🥳', 'Partying Face', 'smileys', ['party', 'birthday', 'celebrate']),
  e('😎', 'Smiling Face with Sunglasses', 'smileys', ['cool', 'shades', 'swag']),
  e('🤓', 'Nerd Face', 'smileys', ['nerd', 'glasses', 'smart']),
  e('🧐', 'Face with Monocle', 'smileys', ['inspect', 'curious']),
  e('😕', 'Confused Face', 'smileys', ['confused']),
  e('😟', 'Worried Face', 'smileys', ['worried']),
  e('🙁', 'Slightly Frowning Face', 'smileys', ['sad']),
  e('😮', 'Face with Open Mouth', 'smileys', ['wow', 'surprised']),
  e('😯', 'Hushed Face', 'smileys', ['surprised']),
  e('😲', 'Astonished Face', 'smileys', ['shocked', 'omg']),
  e('😳', 'Flushed Face', 'smileys', ['embarrassed', 'blush']),
  e('🥺', 'Pleading Face', 'smileys', ['puppy eyes', 'please', 'cute']),
  e('😦', 'Frowning Face with Open Mouth', 'smileys', ['shocked']),
  e('😧', 'Anguished Face', 'smileys', ['anxious']),
  e('😨', 'Fearful Face', 'smileys', ['scared']),
  e('😰', 'Anxious Face with Sweat', 'smileys', ['nervous']),
  e('😥', 'Sad but Relieved Face', 'smileys', ['sad', 'phew']),
  e('😢', 'Crying Face', 'smileys', ['cry', 'tear', 'sad']),
  e('😭', 'Loudly Crying Face', 'smileys', ['sob', 'tears', 'sad']),
  e('😱', 'Face Screaming in Fear', 'smileys', ['omg', 'scream']),
  e('😖', 'Confounded Face', 'smileys', ['frustrated']),
  e('😣', 'Persevering Face', 'smileys', ['struggle']),
  e('😞', 'Disappointed Face', 'smileys', ['sad']),
  e('😓', 'Downcast Face with Sweat', 'smileys', ['stressed']),
  e('😩', 'Weary Face', 'smileys', ['ugh', 'tired']),
  e('😫', 'Tired Face', 'smileys', ['exhausted']),
  e('🥱', 'Yawning Face', 'smileys', ['sleepy', 'bored']),
  e('😤', 'Face with Steam From Nose', 'smileys', ['mad', 'proud']),
  e('😡', 'Pouting Face', 'smileys', ['angry', 'mad']),
  e('😠', 'Angry Face', 'smileys', ['angry', 'upset']),
  e('🤬', 'Face with Symbols on Mouth', 'smileys', ['angry', 'swear']),
  e('😈', 'Smiling Face with Horns', 'smileys', ['devil', 'naughty']),
  e('👿', 'Angry Face with Horns', 'smileys', ['angry', 'devil']),
  e('💀', 'Skull', 'smileys', ['dead', 'skeleton']),
  e('💩', 'Pile of Poo', 'smileys', ['poop']),
  e('🤡', 'Clown Face', 'smileys', ['clown', 'funny']),
  e('👻', 'Ghost', 'smileys', ['boo', 'spooky']),
  e('👽', 'Alien', 'smileys', ['ufo', 'space']),
  e('🤖', 'Robot', 'smileys', ['bot', 'ai', 'cortex']),
  e('😺', 'Grinning Cat', 'smileys', ['cat']),
  e('😸', 'Grinning Cat with Smiling Eyes', 'smileys', ['cat']),
  e('😹', 'Cat with Tears of Joy', 'smileys', ['cat', 'laugh']),
  e('😻', 'Smiling Cat with Heart-Eyes', 'smileys', ['cat', 'love']),
  e('😼', 'Cat with Wry Smile', 'smileys', ['cat']),
  e('😽', 'Kissing Cat', 'smileys', ['cat']),
  e('😿', 'Crying Cat', 'smileys', ['cat', 'sad']),

  // People, Body, Gestures, Gender & Family Variations
  e('👋', 'Waving Hand', 'people', ['hi', 'hello', 'bye'], true),
  e('🤚', 'Raised Back of Hand', 'people', ['hand'], true),
  e('🖐️', 'Hand with Fingers Splayed', 'people', ['five', 'stop'], true),
  e('✋', 'Raised Hand', 'people', ['stop', 'highfive'], true),
  e('🖖', 'Vulcan Salute', 'people', ['spock'], true),
  e('👌', 'OK Hand', 'people', ['ok', 'perfect'], true),
  e('🤏', 'Pinching Hand', 'people', ['small', 'tiny'], true),
  e('✌️', 'Victory Hand', 'people', ['peace', 'two'], true),
  e('🤞', 'Crossed Fingers', 'people', ['luck', 'hope'], true),
  e('🤟', 'Love-You Gesture', 'people', ['love'], true),
  e('🤘', 'Sign of the Horns', 'people', ['rock'], true),
  e('🤙', 'Call Me Hand', 'people', ['call', 'shaka'], true),
  e('👈', 'Backhand Index Pointing Left', 'people', ['left'], true),
  e('👉', 'Backhand Index Pointing Right', 'people', ['right'], true),
  e('👆', 'Backhand Index Pointing Up', 'people', ['up'], true),
  e('👇', 'Backhand Index Pointing Down', 'people', ['down'], true),
  e('☝️', 'Index Pointing Up', 'people', ['one'], true),
  e('👍', 'Thumbs Up', 'people', ['ok', 'yes', 'like', 'good'], true),
  e('👎', 'Thumbs Down', 'people', ['no', 'dislike', 'bad'], true),
  e('✊', 'Raised Fist', 'people', ['fist', 'power'], true),
  e('👊', 'Oncoming Fist', 'people', ['punch', 'bro'], true),
  e('🤛', 'Left-Facing Fist', 'people', ['bump'], true),
  e('🤜', 'Right-Facing Fist', 'people', ['bump'], true),
  e('👏', 'Clapping Hands', 'people', ['clap', 'bravo', 'applause'], true),
  e('🙌', 'Raising Hands', 'people', ['hooray', 'celebrate'], true),
  e('🫶', 'Heart Hands', 'people', ['love', 'care'], true),
  e('🤝', 'Handshake', 'people', ['deal', 'agree', 'friendship']),
  e('🙏', 'Folded Hands', 'people', ['please', 'thanks', 'pray', 'namaste'], true),
  e('✍️', 'Writing Hand', 'people', ['write'], true),
  e('💪', 'Flexed Biceps', 'people', ['strong', 'muscle', 'gym'], true),
  e('👀', 'Eyes', 'people', ['look', 'watch']),
  e('🧠', 'Brain', 'people', ['smart', 'cortex', 'think']),
  e('👶', 'Baby', 'people', ['child', 'kid'], true),
  e('👧', 'Girl', 'people', ['kid', 'female'], true),
  e('👦', 'Boy', 'people', ['kid', 'male'], true),
  e('👩', 'Woman', 'people', ['female', 'gender'], true),
  e('👨', 'Man', 'people', ['male', 'gender'], true),
  e('🧑', 'Person', 'people', ['gender neutral'], true),
  e('👵', 'Old Woman', 'people', ['grandma'], true),
  e('👴', 'Old Man', 'people', ['grandpa'], true),
  e('👩‍💻', 'Woman Technologist', 'people', ['developer', 'coder', 'gender']),
  e('👨‍💻', 'Man Technologist', 'people', ['developer', 'coder', 'gender']),
  e('👩‍⚕️', 'Woman Health Worker', 'people', ['doctor', 'nurse', 'gender']),
  e('👨‍⚕️', 'Man Health Worker', 'people', ['doctor', 'gender']),
  e('👩‍🎓', 'Woman Student', 'people', ['graduate', 'gender']),
  e('👨‍🎓', 'Man Student', 'people', ['graduate', 'gender']),
  e('👩‍🎨', 'Woman Artist', 'people', ['art', 'gender']),
  e('👨‍🎨', 'Man Artist', 'people', ['art', 'gender']),
  e('👩‍🚀', 'Woman Astronaut', 'people', ['space', 'gender']),
  e('👨‍🚀', 'Man Astronaut', 'people', ['space', 'gender']),
  e('👸', 'Princess', 'people', ['crown'], true),
  e('🤴', 'Prince', 'people', ['crown'], true),
  e('🙋‍♀️', 'Woman Raising Hand', 'people', ['question', 'hi']),
  e('🙋‍♂️', 'Man Raising Hand', 'people', ['question', 'hi']),
  e('🤷‍♀️', 'Woman Shrugging', 'people', ['idk', 'shrug']),
  e('🤷‍♂️', 'Man Shrugging', 'people', ['idk', 'shrug']),
  e('🤦‍♀️', 'Woman Facepalming', 'people', ['facepalm']),
  e('🤦‍♂️', 'Man Facepalming', 'people', ['facepalm']),
  e('💃', 'Woman Dancing', 'people', ['dance', 'party'], true),
  e('🕺', 'Man Dancing', 'people', ['dance', 'party'], true),
  e('🏃', 'Person Running', 'people', ['run', 'sport'], true),
  e('🚶', 'Person Walking', 'people', ['walk'], true),
  e('🧑‍🤝‍🧑', 'People Holding Hands', 'people', ['friends', 'couple']),
  e('👭', 'Women Holding Hands', 'people', ['friends', 'sisters']),
  e('👫', 'Woman and Man Holding Hands', 'people', ['couple', 'love']),
  e('👬', 'Men Holding Hands', 'people', ['friends', 'brothers']),
  e('👩‍❤️‍👨', 'Couple with Heart: Woman, Man', 'people', ['love', 'romantic', 'family']),
  e('👩‍❤️‍👩', 'Couple with Heart: Woman, Woman', 'people', ['love', 'romantic', 'family']),
  e('👨‍❤️‍👨', 'Couple with Heart: Man, Man', 'people', ['love', 'romantic', 'family']),
  e('👨‍👩‍👧‍👦', 'Family: Man, Woman, Girl, Boy', 'people', ['family', 'parents', 'kids']),
  e('👨‍👩‍👦', 'Family: Man, Woman, Boy', 'people', ['family']),
  e('👨‍👩‍👧', 'Family: Man, Woman, Girl', 'people', ['family']),
  e('👩‍👩‍👧', 'Family: Woman, Woman, Girl', 'people', ['family']),
  e('👨‍👨‍👦', 'Family: Man, Man, Boy', 'people', ['family']),

  // Animals & Nature
  e('🐶', 'Dog Face', 'animals', ['puppy', 'pet', 'cute']),
  e('🐱', 'Cat Face', 'animals', ['kitty', 'pet', 'cute']),
  e('🐭', 'Mouse Face', 'animals', ['mouse']),
  e('🐹', 'Hamster', 'animals', ['pet', 'cute']),
  e('🐰', 'Rabbit Face', 'animals', ['bunny', 'cute']),
  e('🦊', 'Fox', 'animals', ['fox']),
  e('🐻', 'Bear', 'animals', ['bear']),
  e('🐼', 'Panda', 'animals', ['panda', 'cute']),
  e('🐨', 'Koala', 'animals', ['koala']),
  e('🐯', 'Tiger Face', 'animals', ['tiger', 'bengal', 'bangladesh']),
  e('🦁', 'Lion', 'animals', ['lion']),
  e('🐮', 'Cow Face', 'animals', ['cow']),
  e('🐷', 'Pig Face', 'animals', ['pig']),
  e('🐸', 'Frog', 'animals', ['frog']),
  e('🐵', 'Monkey Face', 'animals', ['monkey']),
  e('🙈', 'See-No-Evil Monkey', 'animals', ['monkey', 'shy']),
  e('🙉', 'Hear-No-Evil Monkey', 'animals', ['monkey']),
  e('🙊', 'Speak-No-Evil Monkey', 'animals', ['monkey', 'oops']),
  e('🐔', 'Chicken', 'animals', ['bird']),
  e('🐧', 'Penguin', 'animals', ['bird', 'cute']),
  e('🐦', 'Bird', 'animals', ['tweet']),
  e('🦅', 'Eagle', 'animals', ['bird']),
  e('🦉', 'Owl', 'animals', ['wise']),
  e('🦋', 'Butterfly', 'animals', ['insect']),
  e('🐝', 'Honeybee', 'animals', ['bee']),
  e('🐢', 'Turtle', 'animals', ['slow']),
  e('🐍', 'Snake', 'animals', ['snake']),
  e('🐳', 'Spouting Whale', 'animals', ['ocean']),
  e('🐬', 'Dolphin', 'animals', ['ocean']),
  e('🐙', 'Octopus', 'animals', ['sea']),
  e('🦄', 'Unicorn', 'animals', ['magic']),
  e('🌸', 'Cherry Blossom', 'animals', ['flower', 'spring']),
  e('🌹', 'Rose', 'animals', ['flower', 'love', 'romantic']),
  e('🌺', 'Hibiscus', 'animals', ['flower']),
  e('🌻', 'Sunflower', 'animals', ['flower', 'sun', 'morning']),
  e('🌼', 'Blossom', 'animals', ['flower']),
  e('🌷', 'Tulip', 'animals', ['flower']),
  e('🌱', 'Seedling', 'animals', ['plant']),
  e('🌲', 'Evergreen Tree', 'animals', ['tree']),
  e('🌴', 'Palm Tree', 'animals', ['beach']),
  e('🍀', 'Four Leaf Clover', 'animals', ['luck']),
  e('🍁', 'Maple Leaf', 'animals', ['autumn']),
  e('☀️', 'Sun', 'animals', ['weather', 'morning', 'hot']),
  e('🌙', 'Crescent Moon', 'animals', ['night', 'eid', 'goodnight']),
  e('⭐', 'Star', 'animals', ['star', 'favorite']),
  e('🌟', 'Glowing Star', 'animals', ['sparkle']),
  e('🌈', 'Rainbow', 'animals', ['colors']),
  e('☁️', 'Cloud', 'animals', ['weather']),
  e('🌧️', 'Cloud with Rain', 'animals', ['rain']),
  e('⚡', 'High Voltage', 'animals', ['lightning', 'pulse']),
  e('🔥', 'Fire', 'animals', ['hot', 'lit', 'flame']),
  e('💧', 'Droplet', 'animals', ['water']),
  e('🌊', 'Water Wave', 'animals', ['ocean']),

  // Food & Drinks
  e('🍏', 'Green Apple', 'food', ['fruit']),
  e('🍎', 'Red Apple', 'food', ['fruit']),
  e('🍐', 'Pear', 'food', ['fruit']),
  e('🍊', 'Tangerine', 'food', ['orange', 'fruit']),
  e('🍋', 'Lemon', 'food', ['sour']),
  e('🍌', 'Banana', 'food', ['fruit']),
  e('🍉', 'Watermelon', 'food', ['summer']),
  e('🍇', 'Grapes', 'food', ['fruit']),
  e('🍓', 'Strawberry', 'food', ['berry']),
  e('🥭', 'Mango', 'food', ['mango', 'bangladesh', 'fruit']),
  e('🍒', 'Cherries', 'food', ['fruit']),
  e('🍑', 'Peach', 'food', ['fruit']),
  e('🍍', 'Pineapple', 'food', ['tropical']),
  e('🥑', 'Avocado', 'food', ['guac']),
  e('🍅', 'Tomato', 'food', ['veg']),
  e('🌶️', 'Hot Pepper', 'food', ['spicy']),
  e('🥐', 'Croissant', 'food', ['bakery']),
  e('🧀', 'Cheese Wedge', 'food', ['cheese']),
  e('🍔', 'Hamburger', 'food', ['burger', 'fastfood']),
  e('🍟', 'French Fries', 'food', ['fries']),
  e('🍕', 'Pizza', 'food', ['slice', 'cheese']),
  e('🌮', 'Taco', 'food', ['mexican']),
  e('🍳', 'Cooking', 'food', ['egg', 'breakfast']),
  e('🍲', 'Pot of Food', 'food', ['curry', 'biryani']),
  e('🍜', 'Steaming Bowl', 'food', ['noodles', 'ramen']),
  e('🍛', 'Curry Rice', 'food', ['rice', 'meal']),
  e('🍣', 'Sushi', 'food', ['japanese']),
  e('🍦', 'Soft Ice Cream', 'food', ['dessert']),
  e('🍩', 'Doughnut', 'food', ['sweet']),
  e('🍪', 'Cookie', 'food', ['biscuit']),
  e('🎂', 'Birthday Cake', 'food', ['party', 'birthday']),
  e('🍰', 'Shortcake', 'food', ['cake']),
  e('🍫', 'Chocolate Bar', 'food', ['sweet']),
  e('🍿', 'Popcorn', 'food', ['movie']),
  e('☕', 'Hot Beverage', 'food', ['coffee', 'tea', 'cha', 'morning']),
  e('🍵', 'Teacup Without Handle', 'food', ['tea', 'matcha']),
  e('🥤', 'Cup with Straw', 'food', ['drink']),
  e('🧃', 'Beverage Box', 'food', ['juice']),
  e('🥂', 'Clinking Glasses', 'food', ['toast', 'celebrate']),

  // Activities & Sports
  e('⚽', 'Soccer Ball', 'activity', ['football', 'goal']),
  e('🏀', 'Basketball', 'activity', ['sport']),
  e('🏈', 'American Football', 'activity', ['sport']),
  e('⚾', 'Baseball', 'activity', ['sport']),
  e('🎾', 'Tennis', 'activity', ['sport']),
  e('🏐', 'Volleyball', 'activity', ['sport']),
  e('🏏', 'Cricket Game', 'activity', ['cricket', 'bangladesh', 'bat']),
  e('🏸', 'Badminton', 'activity', ['sport']),
  e('🏓', 'Ping Pong', 'activity', ['table tennis']),
  e('🥊', 'Boxing Glove', 'activity', ['fight']),
  e('🏆', 'Trophy', 'activity', ['win', 'champion']),
  e('🥇', '1st Place Medal', 'activity', ['gold', 'winner']),
  e('🥈', '2nd Place Medal', 'activity', ['silver']),
  e('🥉', '3rd Place Medal', 'activity', ['bronze']),
  e('🎯', 'Direct Hit', 'activity', ['target', 'goal']),
  e('🎮', 'Video Game', 'activity', ['gaming', 'controller']),
  e('🎲', 'Game Die', 'activity', ['dice']),
  e('🎨', 'Artist Palette', 'activity', ['art', 'paint']),
  e('🎬', 'Clapper Board', 'activity', ['movie', 'film']),
  e('🎤', 'Microphone', 'activity', ['sing', 'voice']),
  e('🎧', 'Headphone', 'activity', ['music']),
  e('🎸', 'Guitar', 'activity', ['music']),
  e('🎹', 'Musical Keyboard', 'activity', ['piano']),
  e('🥁', 'Drum', 'activity', ['beat']),
  e('🎉', 'Party Popper', 'activity', ['congrats', 'celebration', 'birthday']),
  e('🎊', 'Confetti Ball', 'activity', ['party', 'celebration']),
  e('🎈', 'Balloon', 'activity', ['birthday']),
  e('🎁', 'Wrapped Gift', 'activity', ['present', 'birthday']),
  e('🏮', 'Red Paper Lantern', 'activity', ['festival']),
  e('🎇', 'Sparkler', 'activity', ['festival', 'fireworks']),
  e('🎆', 'Fireworks', 'activity', ['festival', 'eid', 'celebration']),

  // Travel & Places
  e('🚗', 'Automobile', 'travel', ['car', 'drive']),
  e('🚕', 'Taxi', 'travel', ['cab']),
  e('🚌', 'Bus', 'travel', ['transit']),
  e('🚑', 'Ambulance', 'travel', ['medical']),
  e('🚒', 'Fire Engine', 'travel', ['truck']),
  e('🚲', 'Bicycle', 'travel', ['bike']),
  e('🏍️', 'Motorcycle', 'travel', ['bike']),
  e('🚆', 'Train', 'travel', ['rail']),
  e('✈️', 'Airplane', 'travel', ['flight', 'trip']),
  e('🚀', 'Rocket', 'travel', ['launch', 'space']),
  e('🛸', 'Flying Saucer', 'travel', ['ufo']),
  e('⛵', 'Sailboat', 'travel', ['boat']),
  e('🚢', 'Ship', 'travel', ['cruise']),
  e('🏠', 'House', 'travel', ['home']),
  e('🏢', 'Office Building', 'travel', ['work']),
  e('🏥', 'Hospital', 'travel', ['health']),
  e('🏫', 'School', 'travel', ['study']),
  e('🕌', 'Mosque', 'travel', ['dhaka', 'eid']),
  e('🏖️', 'Beach with Umbrella', 'travel', ['vacation', 'coxs bazar']),
  e('🏔️', 'Snow-Capped Mountain', 'travel', ['hike']),
  e('🌍', 'Globe Showing Europe-Africa', 'travel', ['world', 'earth']),
  e('🌏', 'Globe Showing Asia-Australia', 'travel', ['asia', 'world']),
  e('🗺️', 'World Map', 'travel', ['map']),

  // Objects
  e('⌚', 'Watch', 'objects', ['time']),
  e('📱', 'Mobile Phone', 'objects', ['note7', 'samsung', 'smartphone']),
  e('💻', 'Laptop', 'objects', ['computer', 'code']),
  e('🖥️', 'Desktop Computer', 'objects', ['pc']),
  e('⌨️', 'Keyboard', 'objects', ['type']),
  e('📷', 'Camera', 'objects', ['photo']),
  e('📹', 'Video Camera', 'objects', ['video']),
  e('📺', 'Television', 'objects', ['tv']),
  e('🔋', 'Battery', 'objects', ['power']),
  e('💡', 'Light Bulb', 'objects', ['idea', 'bright']),
  e('📚', 'Books', 'objects', ['read', 'study']),
  e('📝', 'Memo', 'objects', ['note', 'write']),
  e('📎', 'Paperclip', 'objects', ['attach']),
  e('📌', 'Pushpin', 'objects', ['pin']),
  e('🔒', 'Locked', 'objects', ['privacy', 'secure']),
  e('🔑', 'Key', 'objects', ['password']),
  e('💰', 'Money Bag', 'objects', ['cash']),
  e('💳', 'Credit Card', 'objects', ['pay']),
  e('📦', 'Package', 'objects', ['delivery']),
  e('✉️', 'Envelope', 'objects', ['mail', 'invite']),
  e('🔔', 'Bell', 'objects', ['alert', 'notification']),
  e('🔍', 'Magnifying Glass', 'objects', ['search']),
  e('🛠️', 'Hammer and Wrench', 'objects', ['tools', 'settings']),
  e('⚙️', 'Gear', 'objects', ['settings']),

  // Symbols
  e('❤️', 'Red Heart', 'symbols', ['love', 'heart']),
  e('🧡', 'Orange Heart', 'symbols', ['love']),
  e('💛', 'Yellow Heart', 'symbols', ['love']),
  e('💚', 'Green Heart', 'symbols', ['whatsapp', 'pulsechat', 'love']),
  e('💙', 'Blue Heart', 'symbols', ['love']),
  e('💜', 'Purple Heart', 'symbols', ['love']),
  e('🖤', 'Black Heart', 'symbols', ['love']),
  e('🤍', 'White Heart', 'symbols', ['love', 'pure']),
  e('💔', 'Broken Heart', 'symbols', ['sad']),
  e('💕', 'Two Hearts', 'symbols', ['love']),
  e('💖', 'Sparkling Heart', 'symbols', ['love']),
  e('💗', 'Growing Heart', 'symbols', ['love']),
  e('💘', 'Heart with Arrow', 'symbols', ['cupid', 'romantic']),
  e('💝', 'Heart with Ribbon', 'symbols', ['gift', 'love']),
  e('✨', 'Sparkles', 'symbols', ['magic', 'shine', 'ai']),
  e('💯', 'Hundred Points', 'symbols', ['100', 'perfect']),
  e('💢', 'Anger Symbol', 'symbols', ['angry']),
  e('💥', 'Collision', 'symbols', ['boom']),
  e('💫', 'Dizzy', 'symbols', ['star']),
  e('💬', 'Speech Balloon', 'symbols', ['chat', 'message']),
  e('💭', 'Thought Balloon', 'symbols', ['think']),
  e('💤', 'Zzz', 'symbols', ['sleep', 'goodnight']),
  e('✅', 'Check Mark Button', 'symbols', ['done', 'verified']),
  e('❌', 'Cross Mark', 'symbols', ['no', 'wrong']),
  e('⚠️', 'Warning', 'symbols', ['alert']),
  e('🚫', 'Prohibited', 'symbols', ['block', 'ban']),
  e('❓', 'Question Mark', 'symbols', ['help']),
  e('❗', 'Exclamation Mark', 'symbols', ['important']),
  e('🎵', 'Musical Note', 'symbols', ['song']),
  e('🎶', 'Musical Notes', 'symbols', ['music']),
  e('♾️', 'Infinity', 'symbols', ['forever']),

  // Flags (Bangladesh first)
  e('🇧🇩', 'Bangladesh Flag', 'flags', ['bd', 'bangladesh', 'dhaka']),
  e('🇺🇸', 'United States Flag', 'flags', ['us', 'usa']),
  e('🇬🇧', 'United Kingdom Flag', 'flags', ['uk', 'britain']),
  e('🇮🇳', 'India Flag', 'flags', ['in', 'india']),
  e('🇸🇦', 'Saudi Arabia Flag', 'flags', ['sa', 'ksa']),
  e('🇦🇪', 'UAE Flag', 'flags', ['ae', 'dubai']),
  e('🇸🇬', 'Singapore Flag', 'flags', ['sg']),
  e('🇲🇾', 'Malaysia Flag', 'flags', ['my']),
  e('🇨🇦', 'Canada Flag', 'flags', ['ca']),
  e('🇦🇺', 'Australia Flag', 'flags', ['au']),
  e('🇩🇪', 'Germany Flag', 'flags', ['de']),
  e('🇫🇷', 'France Flag', 'flags', ['fr']),
  e('🇯🇵', 'Japan Flag', 'flags', ['jp', 'anime']),
  e('🇰🇷', 'South Korea Flag', 'flags', ['kr', 'samsung']),
  e('🇵🇰', 'Pakistan Flag', 'flags', ['pk']),
  e('🇹🇷', 'Turkey Flag', 'flags', ['tr']),
  e('🇧🇷', 'Brazil Flag', 'flags', ['br']),
  e('🇪🇸', 'Spain Flag', 'flags', ['es']),
  e('🇮🇹', 'Italy Flag', 'flags', ['it']),
  e('🇳🇵', 'Nepal Flag', 'flags', ['np']),
  e('🇱🇰', 'Sri Lanka Flag', 'flags', ['lk']),
  e('🇮🇩', 'Indonesia Flag', 'flags', ['id']),
  e('🇹🇭', 'Thailand Flag', 'flags', ['th']),
  e('🇶🇦', 'Qatar Flag', 'flags', ['qa']),
];

export const NOTE7_STICKERS: StickerEntry[] = [
  {
    id: 'stk_lol',
    label: 'LOL!',
    emoji: '😂',
    caption: 'TouchWiz LOL',
    bgGradient: 'from-[#FFE55C] to-[#FFB300]',
    accentColor: '#78350F',
  },
  {
    id: 'stk_love',
    label: 'LOVE',
    emoji: '😍',
    caption: 'Heart Eyes',
    bgGradient: 'from-[#FF8FA3] to-[#FF3B6B]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_cool',
    label: 'COOL',
    emoji: '😎',
    caption: 'Note7 Shades',
    bgGradient: 'from-[#60A5FA] to-[#2563EB]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_ok',
    label: 'OK!',
    emoji: '👍',
    caption: 'Thumbs Up',
    bgGradient: 'from-[#34D399] to-[#00A884]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_fire',
    label: 'LIT',
    emoji: '🔥',
    caption: 'On Fire',
    bgGradient: 'from-[#FBBF24] to-[#EA580C]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_think',
    label: 'HMM?',
    emoji: '🤔',
    caption: 'Thinking',
    bgGradient: 'from-[#C084FC] to-[#7C3AED]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_cry',
    label: 'SOB',
    emoji: '😭',
    caption: 'Waterfalls',
    bgGradient: 'from-[#7DD3FC] to-[#0284C7]',
    accentColor: '#FFFFFF',
  },
  {
    id: 'stk_bd',
    label: 'DHAKA',
    emoji: '🇧🇩',
    caption: 'Bangladesh Pride',
    bgGradient: 'from-[#006A4E] to-[#004D38]',
    accentColor: '#F42A41',
  },
  {
    id: 'stk_thanks',
    label: 'THANKS',
    emoji: '🙏',
    caption: 'Thank You',
    bgGradient: 'from-[#FDE68A] to-[#D97706]',
    accentColor: '#FFFFFF',
  },
];

export const GIF_CATEGORIES: Array<{ id: GifCategoryId; label: string }> = [
  { id: 'trending', label: 'Trending' },
  { id: 'popular', label: 'Popular' },
  { id: 'funny', label: 'Funny' },
  { id: 'love', label: 'Love' },
  { id: 'reaction', label: 'Reaction' },
  { id: 'anime', label: 'Anime' },
  { id: 'celebration', label: 'Celebration' },
  { id: 'sad', label: 'Sad' },
];

export const PULSE_GIFS: GifLoopEntry[] = [
  {
    id: 'gif_happy_dance',
    title: 'Happy Dance',
    keywords: ['happy', 'dance', 'party', 'joy', 'trending', 'popular', 'celebration', 'funny'],
    category: 'trending',
    emoji: '😄',
    caption: 'GIF • Happy Dance',
    url: '/gifs/happy_dance.gif',
    previewUrl: '/gifs/happy_dance.gif',
    animationClass: 'animate-bounce',
    bgClass: 'from-amber-400 via-orange-400 to-rose-500',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_laughing_lol',
    title: 'Laughing Out Loud',
    keywords: ['funny', 'lol', 'laugh', 'haha', 'cry', 'popular', 'trending', 'reaction'],
    category: 'funny',
    emoji: '😂',
    caption: 'GIF • Laughing LOL',
    url: '/gifs/laughing_lol.gif',
    previewUrl: '/gifs/laughing_lol.gif',
    animationClass: 'animate-bounce',
    bgClass: 'from-violet-500 via-purple-500 to-indigo-600',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_sending_love',
    title: 'Sending Love',
    keywords: ['love', 'heart', 'kiss', 'romantic', 'trending', 'popular'],
    category: 'love',
    emoji: '😘',
    caption: 'GIF • Sending Love',
    url: '/gifs/sending_love.gif',
    previewUrl: '/gifs/sending_love.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-pink-500 via-rose-500 to-red-500',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_heart_eyes',
    title: 'Heart Eyes Adore',
    keywords: ['love', 'crush', 'adore', 'heart', 'romantic', 'anime', 'reaction'],
    category: 'love',
    emoji: '😍',
    caption: 'GIF • Heart Eyes',
    url: '/gifs/heart_eyes.gif',
    previewUrl: '/gifs/heart_eyes.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-rose-400 via-pink-500 to-fuchsia-600',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_celebration',
    title: 'Celebration Confetti',
    keywords: ['celebration', 'party', 'congrats', 'win', 'birthday', 'popular', 'trending'],
    category: 'celebration',
    emoji: '🎉',
    caption: 'GIF • Celebration!',
    url: '/gifs/celebration.gif',
    previewUrl: '/gifs/celebration.gif',
    animationClass: 'animate-bounce',
    bgClass: 'from-indigo-500 via-purple-500 to-pink-500',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_thumbs_approved',
    title: 'Big Thumbs Up',
    keywords: ['ok', 'yes', 'thumbs', 'good', 'reaction', 'popular', 'funny'],
    category: 'reaction',
    emoji: '👍',
    caption: 'GIF • Approved!',
    url: '/gifs/thumbs_approved.gif',
    previewUrl: '/gifs/thumbs_approved.gif',
    animationClass: 'animate-bounce',
    bgClass: 'from-emerald-400 via-teal-500 to-cyan-600',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_anime_sparkle',
    title: 'Anime Sparkle Burst',
    keywords: ['anime', 'sparkle', 'magic', 'wow', 'kawaii', 'star', 'trending'],
    category: 'anime',
    emoji: '✨',
    caption: 'GIF • Anime Sparkle',
    url: '/gifs/anime_sparkle.gif',
    previewUrl: '/gifs/anime_sparkle.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-sky-500 via-indigo-600 to-purple-700',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_sad_tears',
    title: 'Waterfall Tears',
    keywords: ['sad', 'cry', 'tears', 'sob', 'emotional', 'sorry', 'anime'],
    category: 'sad',
    emoji: '😭',
    caption: 'GIF • So Sad',
    url: '/gifs/sad_tears.gif',
    previewUrl: '/gifs/sad_tears.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-blue-600 via-indigo-700 to-slate-800',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_mind_blown',
    title: 'On Fire Lit',
    keywords: ['wow', 'shock', 'fire', 'lit', 'reaction', 'trending', 'funny'],
    category: 'reaction',
    emoji: '🔥',
    caption: 'GIF • On Fire!',
    url: '/gifs/mind_blown_fire.gif',
    previewUrl: '/gifs/mind_blown_fire.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-orange-500 via-red-500 to-yellow-500',
    source: 'local',
    width: 128,
    height: 96,
  },
  {
    id: 'gif_coffee_break',
    title: 'Morning Tea & Coffee',
    keywords: ['coffee', 'tea', 'cha', 'morning', 'good morning', 'popular', 'celebration'],
    category: 'popular',
    emoji: '☕',
    caption: 'GIF • Tea Break',
    url: '/gifs/coffee_break.gif',
    previewUrl: '/gifs/coffee_break.gif',
    animationClass: 'animate-pulse',
    bgClass: 'from-teal-600 via-emerald-700 to-teal-900',
    source: 'local',
    width: 128,
    height: 96,
  },
];

export function filterLocalSampleGifs(queryText: string, category?: string): GifLoopEntry[] {
  const q = queryText.trim().toLowerCase();
  const cat = category?.trim().toLowerCase() as GifCategoryId | '' | undefined;

  const filtered = PULSE_GIFS.filter((g) => {
    const matchesCat =
      !cat ||
      cat === 'trending' ||
      cat === 'popular' ||
      g.category === cat ||
      g.keywords.includes(cat);

    if (!matchesCat) return false;
    if (!q) return true;

    return (
      g.title.toLowerCase().includes(q) ||
      g.caption.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q) ||
      g.keywords.some((kw) => kw.includes(q))
    );
  });

  if (cat === 'popular') {
    return [...filtered].sort((a, b) => {
      const aPop = a.category === 'popular' || a.keywords.includes('popular') ? 1 : 0;
      const bPop = b.category === 'popular' || b.keywords.includes('popular') ? 1 : 0;
      return bPop - aPop;
    });
  }

  return filtered;
}

export function applySkinTone(emojiChar: string, supportsSkinTone: boolean | undefined, tone: SkinToneModifier): string {
  if (!supportsSkinTone || !tone) return emojiChar;
  const stripped = emojiChar.replace(/\uFE0F$/, '');
  return `${stripped}${tone}`;
}

export function stripSkinToneModifier(emojiChar: string): {
  baseChar: string;
  tone: SkinToneModifier;
} {
  const match = emojiChar.match(/(🏻|🏼|🏽|🏾|🏿)$/);
  if (!match) {
    return { baseChar: emojiChar, tone: '' };
  }
  const tone = match[1] as SkinToneModifier;
  return {
    baseChar: emojiChar.slice(0, -tone.length),
    tone,
  };
}

export function searchNote7Emojis(queryText: string): EmojiEntry[] {
  const q = queryText.trim().toLowerCase();
  if (!q) return NOTE7_EMOJI_CATALOG;
  return NOTE7_EMOJI_CATALOG.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.includes(q)) ||
      item.char === q
  );
}
