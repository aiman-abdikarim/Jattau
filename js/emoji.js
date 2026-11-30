// Emoji catalogue with Russian + English keywords, search and auto-matching.
import { norm, isStopWord, wordTokens, textLang } from './text.js';

const RAW = `
😀 улыбка радость смех веселье счастье smile happy
😂 смех хохот смешно laugh
😊 доброта милый радостный улыбаться kind
😍 любовь влюблен восторг love
😢 грусть печаль слеза плакать sad cry
😡 злость гнев ярость angry
😱 страх ужас испуг fear
😴 сон спать усталость sleep
🤔 думать мысль вопрос think
😎 круто крутой cool
🥶 холод мороз холодно cold
🥵 жара жарко hot
🤒 болезнь болеть больной sick
😇 ангел невинный angel
😈 черт бес дьявол devil
👻 призрак привидение дух ghost
💀 смерть череп death skull
🤖 робот машина robot
👽 инопланетянин пришелец alien
👶 ребенок младенец малыш дитя baby
👦 мальчик сын boy
👧 девочка дочь girl
👨 мужчина отец папа муж man
👩 женщина мать мама жена woman
👴 старик дед дедушка old
👵 старушка бабушка бабка grandmother
👨‍👩‍👧 семья родители family
👫 друзья пара дружба friends
👮 полиция полицейский милиция police
👨‍⚕️ врач доктор медицина doctor
👨‍🏫 учитель преподаватель teacher
👨‍🎓 студент ученик выпускник student
👨‍🍳 повар кухня cook
👨‍🌾 крестьянин фермер пахарь farmer
👨‍🚀 космонавт астронавт astronaut
👑 царь король корона королева царица king queen crown
🤴 принц царевич prince
👸 принцесса царевна princess
🧙 волшебник колдун маг чародей wizard
🧚 фея волшебство fairy
🧜‍♀️ русалка mermaid
🧌 леший тролль troll
🧛 вампир vampire
🦸 герой богатырь hero
🥷 ниндзя воин ninja
💂 солдат стража часовой soldier
🙏 молитва просить спасибо pray
👍 хорошо отлично да like
👎 плохо нет dislike
👏 аплодисменты хлопать браво clap
👋 привет пока здравствуй hello
✋ рука ладонь стоп hand
👉 направо вправо right
👈 налево влево left
👆 вверх наверх up
👇 вниз down
💪 сила сильный мышцы strong
👀 глаза смотреть видеть взгляд eyes
👁️ глаз око eye
👂 ухо слышать слух ear
👃 нос запах нюх nose
👄 губы рот уста mouth
👅 язык taste
🦷 зуб зубы tooth
🧠 мозг ум разум память brain
❤️ сердце любовь любить heart
💔 разбитое расставание heartbreak
💋 поцелуй целовать kiss
💍 кольцо свадьба брак ring
🐶 собака пес щенок dog
🐱 кошка котенок кот cat
🐈 кот кошка cat
🐭 мышь мышка mouse
🐹 хомяк hamster
🐰 заяц кролик зайчик rabbit
🦊 лиса лисица fox
🐻 медведь мишка bear
🐼 панда panda
🐨 коала koala
🐯 тигр tiger
🦁 лев львица lion
🐮 корова бык теленок cow
🐷 свинья поросенок свин pig
🐸 лягушка жаба frog
🐵 обезьяна мартышка monkey
🐔 курица петух цыпленок chicken
🐧 пингвин penguin
🐦 птица птичка воробей bird
🦅 орел ястреб eagle
🦉 сова филин owl
🦆 утка утенок duck
🦢 лебедь swan
🕊️ голубь мир dove
🦜 попугай parrot
🐺 волк волчица wolf
🐗 кабан вепрь boar
🐴 лошадь конь кобыла horse
🦄 единорог unicorn
🐝 пчела мед bee
🐛 гусеница червяк caterpillar
🦋 бабочка butterfly
🐌 улитка snail
🐞 божья коровка жук ladybug
🐜 муравей ant
🕷️ паук паутина spider
🦂 скорпион scorpion
🐢 черепаха turtle
🐍 змея змей гадюка snake
🐉 дракон змей-горыныч dragon
🦖 динозавр dinosaur
🐙 осьминог octopus
🦀 краб crab
🐟 рыба рыбка fish
🐠 рыбка тропическая fish
🐬 дельфин dolphin
🐳 кит whale
🦈 акула shark
🐊 крокодил crocodile
🐘 слон elephant
🦒 жираф giraffe
🦓 зебра zebra
🐪 верблюд camel
🐑 овца баран ягненок sheep
🐐 коза козел goat
🦌 олень лось deer
🐿️ белка squirrel
🦔 еж ежик hedgehog
🦇 летучая мышь bat
🌳 дерево дуб лес tree oak
🌲 ель елка сосна хвоя pine
🌴 пальма palm
🌵 кактус cactus
🌿 ветка ветви листва трава зелень branch
🍀 клевер удача clover
🍁 клен осень лист maple autumn
🍂 листья листопад осень leaves
🌱 росток побег семя sprout
🌾 колос пшеница поле рожь хлеба wheat
🌸 цветок сакура весна цветы blossom
🌹 роза rose
🌻 подсолнух sunflower
🌷 тюльпан tulip
🍄 гриб грибы mushroom
🌍 земля мир планета глобус earth world
🌋 вулкан volcano
⛰️ гора горы скала mountain
🏔️ вершина снег горы peak
🏝️ остров island
🏖️ пляж берег beach
🏜️ пустыня desert
🌊 море волна океан вода лукоморье sea wave ocean
💧 капля вода роса drop water
☀️ солнце день солнечный sun day
🌙 луна ночь месяц moon night
⭐ звезда звезды star
🌟 сияние звезда shine
✨ чудо чудеса волшебство блеск искры magic sparkle
☁️ облако облака туча cloud
⛅ облачно погода weather
🌧️ дождь ливень rain
⛈️ гроза буря storm
⚡ молния электричество гром lightning
❄️ снег снежинка зима мороз snow winter
⛄ снеговик snowman
🌈 радуга rainbow
🔥 огонь пламя костер пожар жар fire
🌪️ ураган вихрь смерч tornado
🌫️ туман мгла fog
💨 ветер дуть wind
🌅 рассвет заря восход утро sunrise morning
🌇 закат вечер sunset evening
🌃 ночь город night
🍎 яблоко apple
🍐 груша pear
🍊 апельсин мандарин orange
🍋 лимон lemon
🍌 банан banana
🍉 арбуз watermelon
🍇 виноград grapes
🍓 клубника земляника ягода strawberry
🍒 вишня черешня cherry
🍑 персик peach
🍍 ананас pineapple
🥕 морковь морковка carrot
🌽 кукуруза corn
🥔 картофель картошка potato
🍅 помидор томат tomato
🥒 огурец cucumber
🧅 лук onion
🧄 чеснок garlic
🍞 хлеб батон каравай bread
🧀 сыр cheese
🥚 яйцо egg
🥛 молоко milk
🍯 мед honey
🍕 пицца pizza
🍔 бургер burger
🍲 суп щи борщ похлебка soup
🍚 рис rice
🍰 торт пирожное cake
🎂 день рождения торт birthday
🍪 печенье cookie
🍫 шоколад chocolate
🍬 конфета сладость candy
🍦 мороженое ice cream
☕ кофе чай coffee
🍵 чай tea
🍷 вино wine
🍺 пиво beer
🍽️ еда обед ужин завтрак food
🏠 дом дома домой house home
🏡 дача усадьба cottage
🏰 замок крепость castle
🏛️ дворец музей храм palace
⛪ церковь храм church
🕌 мечеть mosque
🏫 школа school
🏥 больница hospital
🏢 офис здание building
🏙️ город city
🏘️ деревня село village
⛺ палатка лагерь tent
🌉 мост bridge
🗼 башня tower
🚪 дверь вход door
🪟 окно window
🛏️ кровать постель bed
🪑 стул chair
🛁 ванна bath
🚗 машина автомобиль car
🚌 автобус bus
🚂 поезд паровоз train
✈️ самолет полет plane
🚀 ракета космос rocket
🛸 тарелка нло ufo
🚢 корабль судно ship
⛵ парусник лодка sail
🚲 велосипед bicycle
🛣️ дорога путь road
🗺️ карта map
🧭 компас compass
⏰ будильник время часы clock
⌛ время песочные time
📅 календарь дата calendar
📖 книга сказка чтение читать book
📚 книги учеба books
✏️ карандаш писать pencil
🖊️ ручка pen
📝 записка заметка письмо note
✉️ письмо конверт letter
📜 свиток грамота scroll
🎓 учеба выпуск диплом graduation
🔬 наука микроскоп science
🔭 телескоп астрономия telescope
💡 идея лампа свет idea light
🔑 ключ key
🔒 замок закрыто lock
🗡️ меч кинжал sword
⚔️ битва сражение война мечи battle war
🛡️ щит защита shield
🏹 лук стрела arrow
💣 бомба bomb
🔨 молоток hammer
⚙️ механизм шестеренка gear
⛓️ цепь цепи chain
🧲 магнит magnet
💰 деньги богатство золото money
💎 алмаз бриллиант драгоценность diamond
🪙 монета coin
🎁 подарок gift
🎈 шарик праздник balloon
🎉 праздник веселье party
🎄 елка новый год christmas
🎃 тыква хэллоуин pumpkin
🎵 песня песнь музыка мелодия song music
🎶 музыка ноты music
🎤 микрофон петь пение sing
🎸 гитара guitar
🎹 пианино рояль piano
🥁 барабан drum
🎻 скрипка violin
🎨 рисовать краски искусство art
🖼️ картина рисунок picture
🎭 театр маска theater
🎬 кино фильм movie
📷 фото фотоаппарат camera
📱 телефон смартфон phone
💻 компьютер ноутбук computer
📺 телевизор tv
⚽ футбол мяч football
🏀 баскетбол basketball
🎾 теннис tennis
🏆 победа кубок приз награда trophy win
🥇 первый золото медаль medal
🎯 цель мишень target
🎲 игра кубик dice
🧩 пазл головоломка puzzle
🏃 бег бежать бегать run
🚶 идти ходить шаг walk
💃 танец танцевать dance
🏊 плавать плавание swim
🧘 покой медитация calm
🛌 отдых сон rest
💤 сон спать sleep
💬 разговор говорить сказать слово speak
🗣️ говорить речь крик speak
❓ вопрос question
❗ важно внимание important
✅ правильно верно готово done
❌ нет ошибка неверно no
➕ плюс добавить plus
➖ минус minus
💯 сто отлично hundred
🔢 числа цифры number
1️⃣ один первый one
2️⃣ два второй two
3️⃣ три третий three
🕐 час hour
🌐 интернет мир web
🏳️ флаг flag
🚩 флажок flag
🧸 игрушка медвежонок toy
🪄 палочка волшебная wand
🕯️ свеча свеча candle
🪞 зеркало mirror
🧵 нить нитка thread
👗 платье dress
👕 рубашка футболка shirt
👖 джинсы брюки jeans
👟 обувь кроссовки shoe
👢 сапоги сапог boot
🎩 шляпа цилиндр hat
👓 очки glasses
🌂 зонт зонтик umbrella
💼 работа портфель work
🛒 магазин покупки shop
🏭 завод фабрика factory
⚓ якорь anchor
🛶 лодка челн каноэ boat
🗿 камень статуя stone
🪨 камень валун rock
🏺 кувшин ваза jar
🫖 чайник kettle
🥄 ложка spoon
🍴 вилка нож fork
🧂 соль salt
🌶️ перец острый pepper
🧊 лед ice
🕸️ паутина web
🐾 следы лапы paw
🦴 кость bone
🪶 перо feather
🥚 яйцо egg
🌫️ дым smoke
🌌 вселенная галактика космос universe
☄️ комета comet
🪐 планета сатурн planet
`;

// Kazakh keywords (base forms) + English for image search.
const RAW_KK = `
😀 күлкі қуаныш бақыт күлу шаттық smile
😂 күлу қарқылдау laugh
😍 махаббат ғашық сүю love
😢 қайғы мұң жылау sad
😡 ашу ыза ашулы angry
😱 қорқыныш үрей қорқу fear
😴 ұйқы ұйықтау sleep
🤔 ойлау ой think
🥶 суық аяз cold
🥵 ыстық аптап hot
🤒 ауру науқас sick
👻 елес аруақ ghost
💀 өлім death
🤖 робот robot
👶 бала нәресте сәби baby
👦 ұл boy
👧 қыз girl
👨 ер әке man
👩 әйел ана woman
👴 ата қария шал old
👵 әже кемпір grandmother
👨‍👩‍👧 отбасы family
👫 дос достық friends
👮 полиция полицей police
👨‍⚕️ дәрігер емші doctor
👨‍🏫 мұғалім ұстаз teacher
👨‍🎓 оқушы студент шәкірт student
👨‍🍳 аспаз cook
👨‍🌾 диқан шаруа егінші farmer
👨‍🚀 ғарышкер astronaut
👑 патша хан тәж king
🤴 ханзада prince
👸 ханшайым ханша princess
🧙 сиқыршы бақсы wizard
🦸 батыр қаһарман ерлік hero
💂 сарбаз жауынгер әскер soldier
🙏 дұға рахмет тілек pray
👍 жақсы керемет like
👎 жаман dislike
👏 шапалақ clap
👋 сәлем hello
✋ қол алақан hand
👉 оң оңға right
👈 сол солға left
👆 жоғары up
👇 төмен down
💪 күш күшті мықты strong
👀 көз қарау көру eyes
👂 құлақ есту ear
👃 мұрын иіс nose
👄 ауыз ерін mouth
👅 тіл tongue
🦷 тіс tooth
🧠 ми ақыл зерде brain
❤️ жүрек махаббат heart
💍 сақина үйлену ring
🐶 ит күшік dog
🐱 мысық cat
🐭 тышқан mouse
🐰 қоян rabbit
🦊 түлкі fox
🐻 аю bear
🐯 жолбарыс tiger
🦁 арыстан lion
🐮 сиыр бұзау өгіз cow
🐷 шошқа pig
🐸 бақа frog
🐵 маймыл monkey
🐔 тауық әтеш балапан chicken
🐦 құс торғай bird
🦅 бүркіт қыран eagle
🦉 үкі жапалақ owl
🦆 үйрек duck
🦢 аққу swan
🕊️ көгершін бейбітшілік dove
🐺 қасқыр бөрі wolf
🐴 жылқы ат тұлпар бие horse
🐎 бәйге жүйрік racehorse
🐪 түйе camel
🐑 қой қозы sheep
🐐 ешкі лақ goat
🦌 бұғы марал deer
🐝 ара bee
🦋 көбелек butterfly
🐜 құмырсқа ant
🕷️ өрмекші spider
🐢 тасбақа turtle
🐍 жылан snake
🐉 айдаһар dragon
🐟 балық fish
🐳 кит whale
🐘 піл elephant
🐿️ тиін squirrel
🦔 кірпі hedgehog
🌳 ағаш емен орман тоғай tree
🌲 шырша қарағай pine
🌿 бұтақ жапырақ шөп branch
🍁 күз autumn
🌱 өскін тұқым өсу sprout
🌾 бидай егін дән дала wheat
🌸 гүл көктем flower
🌹 раушан rose
🌷 қызғалдақ tulip
🍄 саңырауқұлақ mushroom
🌍 жер әлем дүние ғаламшар earth
⛰️ тау шың жартас mountain
🏔️ алатау асқар peak
🏝️ арал island
🏖️ жаға жағалау beach
🏜️ шөл desert
🌊 теңіз толқын мұхит sea
💧 су тамшы шық water
🏞️ өзен көл бұлақ river
☀️ күн күндіз сәуле sun
🌙 ай түн moon
⭐ жұлдыз star
✨ ғажайып сиқыр magic
☁️ бұлт аспан cloud
🌧️ жаңбыр нөсер rain
⛈️ дауыл storm
⚡ найзағай lightning
❄️ қар қыс snowflake
🌈 кемпірқосақ rainbow
🔥 от жалын өрт fire
💨 жел wind
🌅 таң шапақ таңертең sunrise
🌇 кеш ымырт sunset
🍎 алма apple
🍐 алмұрт pear
🍊 апельсин orange
🍋 лимон lemon
🍉 қарбыз watermelon
🍈 қауын melon
🍇 жүзім grapes
🍓 құлпынай strawberry
🍒 шие cherry
🥕 сәбіз carrot
🥔 картоп potato
🍅 қызанақ tomato
🥒 қияр cucumber
🧅 пияз onion
🍞 нан bread
🧀 ірімшік cheese
🥚 жұмыртқа egg
🥛 сүт қымыз шұбат milk
🍯 бал honey
🍲 сорпа көже soup
🍚 күріш палау rice
🍰 торт тәтті cake
🍬 кәмпит candy
☕ кофе coffee
🍵 шай tea
🫖 шәйнек kettle
🍽️ тамақ ас дастархан food
🏠 үй мекен баспана house
🏰 қамал бекініс castle
🕌 мешіт mosque
🏫 мектеп school
🏥 аурухана hospital
🏙️ қала city
🏘️ ауыл village
⛺ киізүй шатыр yurt
🌉 көпір bridge
🚪 есік door
🪟 терезе window
🛏️ төсек кереует bed
🚗 көлік машина car
🚌 автобус bus
🚂 пойыз train
✈️ ұшақ airplane
🚀 зымыран ғарыш rocket
🚢 кеме ship
🛶 қайық boat
🚲 велосипед bicycle
🛣️ жол сапар road
🗺️ карта map
⏰ уақыт сағат clock
📅 күнтізбе calendar
📖 кітап ертегі оқу book
📚 білім books
📜 өлең жыр дастан poem
✏️ қарындаш жазу pencil
🖊️ қалам pen
✉️ хат letter
🎓 диплом graduation
💡 идея шам жарық light
🔑 кілт key
🗡️ қылыш семсер sword
⚔️ соғыс шайқас ұрыс battle
🛡️ қалқан shield
🏹 садақ жебе arrow
⛓️ шынжыр тізбек chain
💰 ақша байлық алтын money
💎 гауһар асыл diamond
🎁 сыйлық gift
🎉 мереке той party
🎄 жаңажыл christmas
🎵 ән әуен күй music
🎤 әнші sing
🪕 домбыра dombra
🎹 пианино piano
🥁 дабыл барабан drum
🎨 бояу өнер art
🖼️ сурет картина picture
🎭 театр theater
🎬 кино фильм movie
📷 фото camera
📱 телефон phone
💻 компьютер computer
⚽ футбол доп ball
🏆 жеңіс кубок жүлде trophy
🥇 медаль medal
🎯 мақсат нысана target
🏃 жүгіру run
🚶 жүру жаяу қадам walk
💃 би билеу dance
🏊 жүзу swim
💬 сөз сөйлеу әңгіме speak
🗣️ шешен speech
❓ сұрақ question
✅ дұрыс дайын done
❌ қате mistake
🏳️ ту жалау flag
🇰🇿 қазақстан отан ел мемлекет kazakhstan
🧸 ойыншық toy
🕯️ балауыз candle
🪞 айна mirror
👗 көйлек dress
👢 етік boot
🎩 қалпақ hat
💼 жұмыс еңбек work
🛒 дүкен базар shop
🪨 тас stone
🦴 сүйек bone
🪶 қауырсын feather
🌌 ғалам universe
`;

const parse = (raw, lang) => raw.trim().split('\n').map((line) => {
  const sp = line.indexOf(' ');
  return { e: line.slice(0, sp), k: line.slice(sp + 1).split(/\s+/).map(norm), lang };
});
const LIST = [...parse(RAW, 'ru'), ...parse(RAW_KK, 'kk')];

export const ALL_EMOJI = [...new Set(LIST.map((x) => x.e))];

// ---------- Kazakh morphology (light stemmer) ----------
const KK_LETTERS = /[әғқңөұүһі]/i;
export const isKazakh = (s) => KK_LETTERS.test(s);

const KK_SUFFIXES = [
  'ларымыздың', 'леріміздің', 'ларымыз', 'леріміз', 'ларының', 'лерінің', 'лардың', 'лердің', 'лардан', 'лерден', 'ларға', 'лерге', 'ларда', 'лерде', 'ларын', 'лерін', 'ларды', 'лерді', 'ларым', 'лерім',
  'лары', 'лері', 'дары', 'дері', 'тары', 'тері', 'ымыз', 'іміз', 'ыңыз', 'іңіз', 'ғанда', 'генде', 'қанда', 'кенде',
  'ның', 'нің', 'дың', 'дің', 'тың', 'тің', 'нан', 'нен', 'дан', 'ден', 'тан', 'тен', 'мен', 'бен', 'пен', 'нда', 'нде', 'нан', 'ған', 'ген', 'қан', 'кен',
  'лар', 'лер', 'дар', 'дер', 'тар', 'тер', 'мыз', 'міз', 'сың', 'сің', 'ды', 'ді', 'ты', 'ті', 'ны', 'ні', 'ға', 'ге', 'қа', 'ке', 'да', 'де', 'та', 'те',
  'ым', 'ім', 'ың', 'ің', 'сы', 'сі', 'ын', 'ін', 'ша', 'ше', 'а', 'е', 'ы', 'і', 'м', 'ң',
];
const ALT = { б: 'п', г: 'к', ғ: 'қ' }; // кітабы → кітап, жүрегі → жүрек, тауығы → тауық

// All plausible stems of a Kazakh word form (tries every suffix chain, up to 4 suffixes).
export function kkStems(word) {
  const out = [];
  const add = (x) => { if (x.length >= 2 && !out.includes(x)) out.push(x); };
  let layer = [norm(word)];
  add(layer[0]);
  for (let depth = 0; depth < 4 && layer.length; depth++) {
    const next = [];
    for (const cur of layer) {
      for (const suf of KK_SUFFIXES) {
        if (cur.endsWith(suf) && cur.length - suf.length >= 2) {
          const st = cur.slice(0, -suf.length);
          if (!out.includes(st)) { add(st); next.push(st); }
          const alt = ALT[st.at(-1)];
          if (alt) add(st.slice(0, -1) + alt);
        }
      }
    }
    layer = next;
  }
  return out;
}

// infinitive keywords (жүгіру, билеу) also match the verb root (жүгір-, биле-)
const kwForms = (k) => (k.length >= 4 && k.endsWith('у') ? [k, k.slice(0, -1)] : [k]);

// ---------- search ----------
const stem = (k) => (k.length <= 4 ? k : k.slice(0, Math.max(4, k.length - 2)));

function scoreKeyword(q, k) {
  if (k === q) return 100;
  if (k.startsWith(q) && q.length >= 2) return 80 - (k.length - q.length);
  if (q.length >= 3 && k.length >= 3 && q.startsWith(stem(k))) return 60 - (q.length - k.length);
  if (q.length >= 3 && k.includes(q)) return 30;
  return 0;
}

export function searchEmoji(query) {
  const q = norm(query);
  if (!q) return ALL_EMOJI;
  const stems = q.length >= 3 ? kkStems(q).slice(1) : [];
  const best = new Map();
  for (const it of LIST) {
    let s = 0;
    for (const k of it.k) {
      s = Math.max(s, scoreKeyword(q, k));
      if (stems.length && kwForms(k).some((f) => stems.includes(f))) s = Math.max(s, 70);
    }
    if (s && (!best.has(it.e) || best.get(it.e) < s)) best.set(it.e, s);
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

// Strict match used for automatic replacement. Returns {emoji, en} or null.
// lang: 'kk' enables Kazakh suffix stemming and 2-letter roots (ай, су, ит, үй…).
export function matchWord(word, lang) {
  const q = norm(word);
  const kk = lang === 'kk' || isKazakh(q);
  if (q.length < (kk ? 2 : 3)) return null;
  const stems = kk ? kkStems(q) : null;
  let best = null;
  let bestScore = 0;
  for (const it of LIST) {
    for (const k of it.k) {
      let s = 0;
      if (kk) {
        if (k.length < 2) continue;
        if (k === q) s = 100;
        else {
          const forms = kwForms(k);
          const hit = stems.find((st) => forms.includes(st));
          // longer matched root = more reliable; 2-letter roots only for Kazakh entries
          if (hit && (hit.length >= 3 || it.lang === 'kk')) s = 50 + hit.length * 3 + (it.lang === 'kk' ? 5 : 0);
        }
      } else {
        if (k.length < 3) continue;
        if (k === q) s = 100;
        else if (q.startsWith(k) && q.length - k.length <= 2) s = 70 + k.length;
        else if (k.length >= 6 && q.length >= 5 && Math.abs(k.length - q.length) <= 2 && q.slice(0, k.length - 2) === k.slice(0, k.length - 2)) s = 60 + k.length;
      }
      if (s > bestScore) {
        bestScore = s;
        best = it;
      }
    }
  }
  if (!best) return null;
  const en = best.k.find((k) => /^[a-z]+$/.test(k));
  return { emoji: best.e, en };
}

// English keyword for better image search.
export function englishFor(word, lang) {
  return matchWord(word, lang)?.en || null;
}

const langOf = (tokens) => textLang(tokens.map((t) => t.v).join(''));

function candidates(tokens, marks, lang) {
  const min = lang === 'kk' ? 2 : 3;
  return wordTokens(tokens).filter((t) => !marks[t.i] && t.v.length >= min && !isStopWord(t.v) && !/^\d+$/.test(t.v));
}

/** Pick `count` items spread through the text, preferring a higher score. */
function pickSpread(items, count) {
  if (items.length <= count) return items;
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const chosen = sorted.slice(0, count);
  return chosen.sort((a, b) => a.tok.i - b.tok.i);
}

/** Replace a share of content words with emoji hints. Density 1 marks every matched word. */
export function autoEmojiMarks(tokens, marks = {}, density = 1) {
  const out = { ...marks };
  const total = wordTokens(tokens).length;
  const want = Math.max(1, Math.round(total * density));
  const lang = langOf(tokens);
  const seen = new Set();
  const items = [];
  for (const tok of candidates(tokens, marks, lang)) {
    const m = matchWord(tok.v, lang);
    if (!m) continue;
    const n = norm(tok.v);
    items.push({ tok, emoji: m.emoji, score: (seen.has(n) ? 0 : 10) + tok.v.length });
    seen.add(n);
  }
  for (const it of pickSpread(items, want)) out[it.tok.i] = { type: 'emoji', value: it.emoji };
  return out;
}
