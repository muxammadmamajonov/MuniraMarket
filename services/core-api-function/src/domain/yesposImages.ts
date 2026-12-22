import { latinKey, words } from './yesposCatalog.ts';

/**
 * Illustrative photo for a product that has none: YesPOS sends no pictures, so a new product
 * starts with the photo of its *kind* ("a jar of honey"), taken from the words in its name.
 * The files live in `apps/web/public/products/` (sources in SOURCES.md there); the storefront
 * labels them as illustrative. Like the category, it is only a starting point: the sync writes
 * it once, when it creates the product, and never replaces a photo an admin chose.
 *
 * Every picture is our own drawing (built from Fluent Emoji or drawn for this project), never a stock photo of some other
 * product: a real photo has to be of the product itself. A kind we have no fitting drawing for
 * (dragon fruit, beetroot) maps to `null` and the product keeps no picture rather than a wrong one.
 *
 * The first matching line wins, so brands and compound products come before the plain words they
 * contain (chewing gum with strawberry is not a strawberry). Fragment syntax: see `words()`.
 */
const KINDS: ReadonlyArray<readonly [file: string | null, fragments: string]> = [
  // Toys first: their names borrow every other word ("MEVA NABOR", "PASUDA TEA SET").
  ['qogirchoq-kiyimi', 'barbi kiyim'],
  ['qogirchoq-malika', 'barbi$, barbie, kukla'],
  ['shar', 'shar sht'],
  ['sovun-pufagi', 'pufakcha, puzeryok, milniy puzir'],
  ['kosmetika', 'nabor kas?metika, nabor kosmetika'],
  ['shifokor-oyinchoq', 'doktor nabor, bosida doctor, chemodan doctor'],
  ['choynak-oyinchoq', 'pasuda tea, posuda tea'],
  ['pitsa-oyinchoq', 'pizza nabor, fast food set'],
  ['quyon-oyinchoq', 'quyon nabor'],
  ['asboblar-oyinchoq', 'instrument, chemodan'],
  ['toppon-oyinchoq', 'pistolet jh, igrushka pistolet'],
  ['politsiya-oyinchoq', 'patrul, bmw police'],
  ['taksi-oyinchoq', 'taksi'],
  ['avtobus-oyinchoq', 'avtobus'],
  ['poyezd-oyinchoq', 'poyez'],
  ['ot-ochirish-oyinchoq', 'pojar'],
  ['jip-oyinchoq', 'gelik, moshina jip'],
  ['poyga-oyinchoq', 'drift car, bugatti'],
  ['ayiqcha', 'teddy ayiq, teddi ayiq'],
  ['konstruktor', 'lego$, modelka, madelka, igrushka bosida, igrushka spasatel'],
  [
    'mashina-oyinchoq',
    'avtobus, bugatti, gelik, drift car, bumper car, moshina, mmoshina, mc quin, p y tecla, patrul, eskavat, rul \\d, dodge, bmw, mercedes, poyez, igrushka mc, taksi, pojar, moka bumper',
  ],
  [
    'oyinchoq',
    'igrushka, naruto, telishka, chemodan, slaym, plastilin, zombi nabor, sonik nabor, toy story, quyon nabor, pasuda tea, nabor fen, pizza nabor, doktor nabor, nabor pauk, spiderman, tikuv mashina, meva nabor, lolo syurpriz, kinder puzzle, instrument, hello kitty, shar sht, puzer',
  ],
  // Two brand names that also belong to other shelves.
  ['makkajoxori', 'naturella.*(?:425|noxot), kukuruza.*naturella'],
  [
    'qahva-banka',
    'kofe (?:odnoraz|jacobs|yakobs|shtuch), jacobs, yakobs, nescafe, maccoffee, espresso',
  ],
  // Baby.
  [
    'taglik',
    'huggies, xaggis, babyboo, lalaku, lody baby, kippers, podguz, trusik, prima pampers, pampers',
  ],
  [
    'bolalar-aralashmasi',
    'nan$, nestogen, nutrilak, friso, humana, smes molochn, smes suxaya, suxaya smes, suxaya molochn',
  ],
  [
    'bolalar-pyuresi',
    'fruto ?nya pure, fruto nya 190, agusha yabloko, agusha grusha, agusha 4s, pyure frukt',
  ],
  ['botqa', 'nestle.*kasha, kasha, nestle shagay, gerkules, ovsyanka kg, uvelka, oats'],
  [
    'nam-salfetka',
    'vlaj[a-z]* salf, salfetk[a-z]* vlaj, vlajn, natural fresh, nat fresh, elma gigien, elma sirka, antebacterial, salfetki dlya uborki',
  ],
  ['bolalar-parvarishi', 'johnson, bubchen, detskoe maslo, detskiy krem, detskaya butil, caillin'],
  // Hygiene and cosmetics.
  [
    'tish-chotkasi',
    'tish cho, chotka, shyotka zub, zubnaya sh, colgate (?:360, classic clean, neo, zig), colgate 360, colgate classic, colgate neo, colgate zig, colgate tish, oral b, orol b.*chot, brushuz, cheeks floss',
  ],
  ['ogiz-chayish', 'opolaskivatel (?:rta|pl|250), colgate .*opolask, plax, colgate plaks'],
  [
    'tish-pastasi',
    'zubnaya past, pasta zubn, tish past, splat, parodont, marvis, miswak, misvak, dabur, blend a med, colgate, lacalut, aquafresh, signal',
  ],
  [
    'prokladka',
    'always, bella$, libresse, discreet, evony, femini, prokladk, tampon, tampax, kotex, naturella$',
  ],
  ['paxta-tayoqcha', 'uxa chist, vatnie, vatyani, uxochist'],
  ['soch-boyogi', 'palette, color naturals, kraska dlya vol, fructis goji'],
  ['ustara', 'gillette, ustara, lezv, rapira, posle brit, posle doj, pena dlya brit'],
  [
    'dezodorant',
    'rexona, reksona, deodor, dezod, dezdor, emotion, antipersp, atipersp, deo$, speed stick, old spice, axe$, nivea (?:men|ayollar|erkak|150|aellar|sprey), t nivea, sprey nivea, karandash nivea, nivea.*a y',
  ],
  [
    'dush-geli',
    'gel dly?a? dush, geldlya, gel dush, nivea lemon, shower gel, body wash, dush uchun, gel uxod, gel parvar, nivea gel, gel intim',
  ],
  [
    'shampun',
    'shampun, shampoo, shampuan, shanpun, elsev, clear$, head ?shoulder, head$, pantene, kerasys, trichup, garnier fructis, garnier, schauma, konditsioner dlya vol, wellaflex, sochlar, opolaskivatel dlya vol, mitsel, mitsely, micell',
  ],
  [
    'suyuq-sovun',
    'jidkoe m, jidkoe kr, suyuq sovun, milana, olivia .*(?:500|1l|1000), puffiks, penka dlya ruk',
  ],
  [
    'qol-kremi',
    'krem dly, krem d ruk, dove.*(?:cream|krem dlya), hand cream, krem inten, krem konts, krem ot, krem dly, vaseline, nivea creme, nivea krem, feramon, boro plyus, boro plus, love cream, dove body, romashkovo, loreal men, belle jardin, laka$, lak$, eveline krem, evelin',
  ],
  [
    'sovun',
    'milo, mila$, sovun, soap, duru$, palmolive, silk$, olivia, dove, royal lather, alisa, savannah, navio, tik tak atir',
  ],
  // Household chemistry.
  [
    'havo-xushboylagich',
    'osvejitel, osvijitel, air ?wick, air freshener, eletto, by provence, febreze',
  ],
  [
    'unitaz-tozalagich',
    'domestos, bref, utenok, utyonok, uteno, unitaz, bloki dlya tual, krot$, slivn, belizna, beliz',
  ],
  [
    'idish-yuvish',
    'fairy, aos$, dlya mitya pos, dlya pos, dosgel, idish yuv, venus gel, gel venus, finish, safos',
  ],
  [
    'konditsioner-kir',
    'lenor, vernel, ver nel, yumos, perwoll, morni flora, konditsioner dlya bel',
  ],
  [
    'kir-geli',
    'persil (?:gel|glubok|deep|color|kolor), gel dlya stirki, kopum (?:jid|dew|blos), jidkiy gel kopum',
  ],
  [
    'kir-kukuni-quti',
    'stir poroshok, stiralniy, poroshok kopum, persil, ariel, tide$, mif kg, mif$, kopum, copum, bavi, ushastiy, vanish, otbeliv, oxi, sovuq soflik, pemol, chistol, barf, rakhsha, soda kukun, salixan oq',
  ],
  [
    'oyna-tozalagich',
    'azelit, grass, cif$, clean glass, dlya stek, chistyash, home cleaner, gloss prof, uborka, chistiy kazan, calgon, antijir, anti jir',
  ],
  // Paper, kitchen and stationery.
  ['tualet-qogozi-ill', 'tualetnaya bum'],
  ['salfetka', 'zewa, zeva, salfetk, nos platki, bumaga sneg'],
  ['qogoz-rulon', 'bumajnoe pol, polotents'],
  [
    'gubka',
    'gubk, gupk, mochalk, tryapk, mikrofibr, netkan, pol latta, sochiq, clean cloth, gilam chutka',
  ],
  ['qolqop', 'perchatk, qolqop'],
  ['plyonka', 'streych, stretch, plyonka, niso rulon, niso ol, miso plita'],
  ['folga-rulon', 'niso alyum, permanent list, garnet falga'],
  ['axlat-qopi', 'paket dlya mus, super lyuks, miso'],
  ['skotch', 'skotch, izalent, lipuchka'],
  ['yelim', 'super kley, kley, pstolet kley, kogoz keley, keley'],
  ['batareyka', 'batareyk, batarey, duracell, durasell'],
  ['paypoq', 'noski, paypoq, paypok'],
  ['tish-tozalagich', 'zuboch, zubach, bambuk'],
  [
    'bir-martalik-idish',
    'odnarazviy, odnorazoviy, muraveniy idish, trubochka konteyn, bonka krishka, tortburchak',
  ],
  ['chizgich', 'lineyka'],
  ['qalam', 'qora qalam, karandash, bic mex'],
  ['daftar', 'daftar, bloknot, notibook, my word'],
  ['ruchka', 'ruchka, qalam$, marker, ukazka, shtrix'],
  ['mushuk-ozuqasi', 'felix, feliks, korm dlya'],
  ['gugurt-quti', 'gugurt'],
  ['gugurt', 'zajigalk, esse$'],
  // Snacks named after a brand, before the flavour words.
  ['suxarik', 'flint, suxar, grenki, xrustof, bogatir, bake rolls'],
  ['chips', 'lay ?s$, leys, leyz, pringles, chips, cheetos, cheers'],
  ['popkorn', 'popkorn, popcorn, pop korn'],
  [
    'saqich',
    'orbit, trident, jevatel, wrigley, jivach, jivay, saqich, big ?babol, hubba, vivident, dirol, pulpy alif, ^alif, j r$, mentos (?:bot|jev|tarv|uzum|pure|air|myata)',
  ],
  ['ledenets', 'chupa, chups, ledenets, cavendish, i mint, tic ?tac, tik tak draje, mentos'],
  ['marmelad', 'marmel, max fun, fruit ?tella, jeley, chervya, toffi, toffe, frumelad'],
  ['zefir', 'marshm, zefir'],
  ['draje', 'm m s, mms, m m$, skittles, skittels, draje, maltes'],
  ['kinder-tuxum', 'kinder (?:sur|joy|syur|kug), yayts.*kinder'],
  [
    'batonchik',
    'snickers, snikers, mars$, twix, tviks, bounty, baunti, bounti, milky way, kit ?kat (?!330), nuts$, batonch, baton$, kinder, picnic, strobar, nut go, stroibar',
  ],
  [
    'tort',
    'tort$, tortik, akulchev, choco pie, chocopie, barni, halley, pankie, baklav, pirojn, pirog, biskvit, rulet, keks, cake, orion, kontik, zavarnoy, krember, bulochk, okeyk, chizkeyk, brownie, chakchak',
  ],
  [
    'vafli',
    'vafl(?!.*plomb), vafel(?!.*plomb), waffle, wafer, loacker, locker, hanuta, konafetto, trubochk, yota, miller',
  ],
  ['kruassan', 'kruas, kurasan, croiss, 7 ?days'],
  ['sushka', 'sushk, barank, teshikkul, taralli'],
  ['kreker', 'kreker, tuc$, cracker, cracket, xlebts, dr korner, korner, baltik, lovita krek'],
  [
    'pechenye',
    'pechen, pecen, cookie, biscuit, oreo, biscolata, biskolata, yubiley, lotus, biscoff, gullon, gulon, lovita, zarqand, pocky, poky, kuxmaster, digest, ragarik, pryanik, yashkino, ulker potibor, bisclata, relkon, akulch, bruni, jacobsens, kulcha, desobry, ole pech, pishiriq',
  ],
  ['holva', 'xolva, halva'],
  [
    'shokolad-pasta',
    'nutella, chococream, chocotella, shokoladnaya past, milka pasta, hazelnut pasta',
  ],
  ['yeryongoq-pasta', 'pasta arax, pasta iz kesh, pasta kunj'],
  [
    'shokolad-konfet',
    'raffaello, rafaello, ferrero, merci, mersi, guylian, lindor, konfet, truf, celebrat, kommunarka, qoraqum, mishka, belgi, assort, velona, pral, roshen, novogod, konti, karovka, korovka, ptich, svetlog.*konf, swiss lux, butch, morella, soufle, sufle, karamel, iris$, carmelia, karmeliya, krafers, rotfront, du conf, master sel, svetlogor[a-z]* kg, sladko',
  ],
  [
    'shokolad-plitka',
    'shokolad(?!.*(?:kokteyl|sut|plomb|muz|glaz)), shokalad, chocol(?!.*milk), milka, alpen gold, toblerone, ritter, millenn, pobeda, alyonka, alenka, babaev, raxat, lindt, choco, terry, delights, dubay, bayan sulu',
  ],
  // Drinks.
  [
    'energetik',
    'adrenalin, red bull, flash, monster, gorilla (?!malt), jaguar, saber, dizzy, plus 18, energy drink',
  ],
  ['kola', 'coca cola, coka cola, pepsi, milliy cola, dr pepper'],
  ['apelsin-gazli', 'fanta$, mirinda'],
  [
    'gazli-suv-shisha',
    'sprite, 7 ?up, laimon, borjomi, essentuki, chortoq, pellegr, pelligr, mineral suv, butilka mineral',
  ],
  [
    'limonad',
    'chernogolov, nataxtari, limonati, limonad, barbican, barbikon, garden, montella refresh, kinza, moxito, mojito, shatoot, shotut, love is, royal (?:mox|pom), mr ananas, mr$, dmek, gorilla malt, mozzi, noisy, yurtim, blanc bleu, ou7, sultan, zer limon, tamli pet but, aloe, nico nico, rita$, kvas$',
  ],
  [
    'sovuq-choy',
    'lipton, fuse ?tea, ays$, sovuq choy, sovukli, choy.*pet but, choy ichimlig, chay ceylon.*pet, moychechak',
  ],
  [
    'sharbat',
    'dobriy (?!dok|ut|skaz), rich$, cappy, pulpy, bliss, dena, dinay, santal.*sok, viko, sochnaya, ermak.*(?:sok|nektar|sharbat|apels), agusha, ya$, fruto ?nya, smoothie, sok$, nektar',
  ],
  [
    'ichimlik-suvi-ill',
    'hydrolife, bonaqua, evian, montella, gidra$, panna 0, santal, suv pet, suvi pet, pet butilka 1 l',
  ],
  // Coffee, tea, cocoa.
  [
    'kakao',
    'kakao porosh, olye kakao, aprel kakao, kakao$(?!.*(?:shok|pech)), nesquik 2, nesquik$(?!.*(?:duo|choco|zavt|nap|kokt|sut))',
  ],
  ['kofe-donasi', 'arabika kg, v zern, zern$, crema 1000, caffe crema, crema intensa, lavazza'],
  [
    'qahva-banka',
    'kofe, coffee, cofe$, nescafe, jacobs, egois, bushido, davidoff, tchibo, movenpick, carte noire, tora ?bika, camel, papparich, kahwa, karak, cappuccin, champion ken, maccoffee',
  ],
  [
    'paketli-choy',
    'choy.*25 pak, chay.*(?:25|50|10sht|pak|bags), tess.*25, ahmad.*25, choy.*paketik',
  ],
  [
    'yashil-choy-ill',
    'choy.*yashil, kok choy, chay zel, zelen[a-z]* chay, tess style, kok seylon, xitoy, 110 oliy',
  ],
  ['qora-choy-ill', 'choy$, chay$, tess, ahmad, axmad, impra, tudor, tyudor, lancaster, tea$'],
  // Canned food and sauces.
  ['mayonez', 'mayonez, mayo$, provans, monarx, perepel, sloboda, maselko (?!chil)'],
  [
    'ketchup',
    'ketchup, kechup, tomat past, tomatnaya past, tomat ittif, heinz, maxeev kabob, garimdori, adjika',
  ],
  ['soya-sous', 'soev, soy sauce'],
  ['chili-sous', 'chili, tabasco, sous$, chim chim, gorchits, xantal, dijon'],
  ['murabbo', 'djem, varenye, varene, murabbo, dalfour, russkiy produkt, maxeev'],
  ['asal-kuzacha', 'asal'],
  [
    'quyultirilgan-sut',
    'sgush, cugush, quyultir, doren, doreen, mari moloko, zareche, alekse+vsk, alekseevsk, aleksevck, mamamilla, varenka',
  ],
  [
    'baliq-konserva',
    'shprot, sardin, kaija, riga ?gold, riga, za rodinu, kilka, skumbriya, tunets, konservi rib, ribn, barsh, seld$',
  ],
  [
    'zaytun-yogi',
    'oliv[a-z]* mas, maslo oliv, rastitelnoe oliv, iberica, coopoliva eks, maslo coop, ekstra vird, olive oil',
  ],
  ['zaytun', 'coopoliva, maslin, zaytun, oliv[a-z]* s'],
  [
    'makkajoxori',
    'sladk[a-z]* kukuruza, kukuruza, bonduelle, goroshek, kuzya, makkajuxori, makkajo',
  ],
  ['ananas-konserva', 'ananas[a-z]* (?:kol|mer|mik), veranda anan'],
  ['gosht-konserva', 'tushen, tushonk, poyqadam, yazik gov, pashtet'],
  ['pista-ill', 'pista'],
  [
    'semechka',
    'semichk, semechk, kungaboqar ur, urug$, jinn, djinn, ermak qov, mega premium, kungaboqar(?! yog), mega semech, ermak (?:tuz|sariq|kora|dudl)',
  ],
  [
    'tuzlama',
    'moskovsk, zuly? ?baraka, zulya, tuzlangan, tuzlama, marin, ogurts, jalapeno, tukas, xalapeno, chimchi, chim chi, kimchi, solen[a-z]* pom, bodring mol, marinelle, kak ranshe, artilgan, ikra$, assorti',
  ],
  // Dry groceries.
  ['nohot', 'gorox makfa, makfa.*(?:tariq|arpa|perlov|gorox)'],
  [
    'lapsha',
    'doshirak, samyang, buldak, ramen, rollton, big bon, hot lunch, xot lanch, lapsha b, bistrogo prig, ugra tez, vermishel bist, funchoz',
  ],
  ['makaron-ill', 'makfa, makaron, spaget, barilla, makiz, lapsha, vermish, ugra, beshbar'],
  ['nonushta-yormasi', 'zavtrak(?!.*cho), nesquik, xrutka, kukuruzn[a-z]* tsvet, kit ?kat 330'],
  ['guruch-qop', 'guruch, ris$'],
  ['grechka-ill', 'grechk'],
  ['un-qop', 'un$, muka, oltin don, altin dan, turon'],
  ['yasmiq', 'mosh$, chechiv'],
  ['nohot', 'nohot, gorox, fasol, loviya, perlov, arpa$'],
  ['shakar-ill', 'shakar$, qand$, novasweet, novot, novvot'],
  ['tuz-ill', 'tuz$, tuzi$, sol$'],
  ['pishiriq', 'drojji, torto, ltz, jelatin, kraxmal, soda$'],
  [
    'ziravor',
    'zira$, murch, ziravor, priprav, kunjut, perets, spice, bulon, uksus, sirka, kislota',
  ],
  [
    'yog-shisha',
    'maslo pods, podsolnech, oleina, oleyna, semechka pod, zolotaya sem, zateya, maslo xlop, xlopkov, paxta yog, avedov',
  ],
  // Nuts and seeds.
  ['yongoq-ill', 'yongoq, bodom, yer yong, kesh, shordanak, gajak, funduk, magiz'],
  ['turshak', 'turshak, mayiz, kuraga'],
  ['qurt', 'qurt$, kurt$, qurti$'],
  // Dairy, chilled, frozen.
  ['muzqaymoq', 'marojn, morojen, plombir, eskimo, bahroma, ice and gold, singapore, icecream'],
  ['sutli-kokteyl', 'kokteyl, nesquik nap, baskin'],
  [
    'yogurt',
    'yogurt, activia, aktivia, actimel, campina, danone, fruttis, nejniy, ermigurt, chudo, afsan, svaliya 4',
  ],
  ['brinza-ill', 'pishloq.*brinz, brinz, feta, xanskiy, suluguni, samarqand sir'],
  [
    'pishloq-bolagi',
    'pishloq, sir$, hochland, hohland, plavlen, plav, labne, philadelphia, mascarp, taplyon, toplyon, sirn, shayba, alsafi, president, prezident, kosichka, viola, violla',
  ],
  ['tvorog', 'tvorog, tvorg, tvarog, sirok'],
  ['smetana', 'smetan, qaymoq, slivki'],
  ['qatiq-ill', 'kefir, biokefir, ayron, qatiq, katik'],
  [
    'saryog-bolagi',
    'saryog, butter, lurpak, maslo sliv, sliv[a-z]* maslo, donna, donna82, bon$, bon 82, lider yog, lider$, valio, shvedsk, ulker yog, 7 utra, maslo sv, maslo l, musaffo yog, lactel yog[a-z]* 8, margarin, spred, ona yog, ulker yayla',
  ],
  ['yog-shisha', 'yog$, maslo'],
  ['sut-ill', 'sut$, sutim, sutas, moloko, lactel, laktel, milk$'],
  ['tuxum-ill', 'tuxum'],
  // Meat and fish.
  ['chuchvara', 'chuchvara, mampar, pelmen, tefteli, kotlet'],
  ['tovuq-ill', 'tovuq, parranda'],
  ['sosiska', 'sosisk, cocisk, sardelk, eger'],
  [
    'kolbasa-batoni',
    'kolbasa, servelat, doktor, andalus, salyami, sherin$, rozmetov, kraksk, aristokrat, karper',
  ],
  ['baliq', 'seledoch, forel, losos, baliq, santa brem'],
  ['mol-gosht-ill', 'gosht, farsh'],
  // Fast food and bread.
  ['sendvich', 'sendvich'],
  ['burger', 'burger'],
  ['yopgan-non', 'lavash'],
  ['yopgan-non', 'patir, non$, qatlama, xamir, testo dlya'],
  ['qora-non-ill', 'tostr, tost$, xleb$, bulk'],
  // Fresh fruit and vegetables.
  ['olma-ill', 'olma$'],
  ['banan-ill', 'banan$'],
  ['uzum-ill', 'uzum$, muskak'],
  ['limon-ill', 'limon mes, limon kg'],
  ['mandarin', 'mandarin'],
  ['apelsin', 'apelsin kg, apelsin er, apelsin$'],
  ['kivi', 'kivi kg, kiwi kg, kivi$'],
  ['mango', 'mango dona, mango kg'],
  [null, 'dragon'],
  ['nok', 'nok kg, nok dush, nok$'],
  ['qulupnay', 'qulupnay$'],
  ['golubika', 'golubika'],
  [null, 'marakuya dona, marakuya$'],
  ['avokado', 'avakado, avokado'],
  [null, 'anor kg, anor$'],
  ['kokos', 'kokos$, kakos'],
  ['pomidor-ill', 'pomidor, pamidor'],
  ['bodring-ill', 'bodring'],
  ['kartoshka-ill', 'kartosh'],
  ['sabzi-ill', 'sabzi$'],
  ['piyoz-ill', 'piyoz, mone kok'],
  ['karam', 'karam$, karom, aysberg'],
  [null, 'gulkaram'],
  ['bolgar-qalampiri-ill', 'bolgar'],
  ['baqlajon', 'baqlajon'],
  [null, 'lavlagi'],
  [null, 'turup, redisk, sholgom'],
  [null, 'qovoq$'],
  [null, 'kabach'],
  ['kokat', 'zelen$, myata$, selder, ukrop, kinza$'],
  ['zanjabil', 'imbir$'],
  ['nori-varaq', 'nori$'],
  ['soyabon', 'zontik'],
];

const RULES = KINDS.map(([file, fragments]) => [file, words(fragments)] as const);

/** Every photo the rules can return, for the test that checks the files exist. */
export const KIND_PHOTOS: readonly string[] = [
  ...new Set(KINDS.flatMap(([file]) => (file === null ? [] : [file]))),
];

export function kindPhotoFor(name: string): string | null {
  const key = latinKey(name);
  for (const [file, pattern] of RULES) {
    if (pattern.test(key)) return file === null ? null : `/products/${file}.webp`;
  }
  return null;
}
