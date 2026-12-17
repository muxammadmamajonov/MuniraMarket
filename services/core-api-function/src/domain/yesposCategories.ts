import { FALLBACK_CATEGORY, hsHeading, latinKey, type TargetCategory } from './yesposCatalog.ts';

/**
 * Which storefront category a YesPOS product starts in. Only used when the sync creates a
 * product: an admin's later choice is never overwritten. Order: brand overrides, the MXIK tax
 * code's HS heading, words in the name, then "other".
 *
 * Word lists hold regular-expression fragments matched at the beginning of a word of
 * `latinKey(name)` (lower-case Latin, so Cyrillic and Latin spellings share one entry); `$`
 * at the end of a fragment means "whole word".
 */
type Rule = readonly [TargetCategory, RegExp];

function words(list: string): RegExp {
  const fragments = list
    .split(',')
    .map((fragment) => fragment.trim().replace(/\s+/g, ' '))
    .filter((fragment) => fragment !== '')
    .map((fragment) => fragment.replace(/\$$/, '\\b'));
  return new RegExp(`\\b(?:${fragments.join('|')})`);
}

/** HS heading or chapter -> category; the longest matching prefix wins. */
const HS_CATEGORIES: ReadonlyMap<string, TargetCategory> = new Map<string, TargetCategory>([
  ['02', 'demo-gosht'],
  ['03', 'demo-gosht'],
  ['04', 'demo-sut'],
  ['0409', 'demo-choy-shirinlik'],
  ['07', 'demo-mevalar-sabzavotlar'],
  ['08', 'demo-mevalar-sabzavotlar'],
  ['0801', 'gazaklar'],
  ['0802', 'gazaklar'],
  ['09', 'demo-choy-shirinlik'],
  ['0904', 'demo-yog-ziravor'],
  ['0910', 'demo-yog-ziravor'],
  ['10', 'demo-bakaleya'],
  ['11', 'demo-bakaleya'],
  ['15', 'demo-yog-ziravor'],
  ['16', 'konserva-souslar'],
  ['1601', 'demo-gosht'],
  ['17', 'demo-choy-shirinlik'],
  ['1701', 'demo-bakaleya'],
  ['18', 'demo-choy-shirinlik'],
  ['1901', 'bolalar'],
  ['1902', 'demo-bakaleya'],
  ['1904', 'demo-bakaleya'],
  ['1905', 'demo-choy-shirinlik'],
  ['20', 'konserva-souslar'],
  ['2005', 'konserva-souslar'],
  ['2008', 'gazaklar'],
  ['2009', 'demo-ichimliklar'],
  ['2103', 'konserva-souslar'],
  ['2104', 'demo-bakaleya'],
  ['2105', 'demo-sut'],
  ['22', 'demo-ichimliklar'],
  ['2209', 'demo-yog-ziravor'],
  ['25', 'demo-yog-ziravor'],
  ['33', 'uy-gigiyena'],
  ['3307', 'uy-gigiyena'],
  ['34', 'demo-uy-rozgor'],
  ['3401', 'uy-gigiyena'],
  ['48', 'demo-uy-rozgor'],
  ['63', 'demo-uy-rozgor'],
  ['76', 'demo-uy-rozgor'],
  ['82', 'uy-gigiyena'],
  ['85', 'demo-uy-rozgor'],
  ['95', 'bolalar'],
  ['9619', 'uy-gigiyena'],
]);

/**
 * Checked before the tax code and the general rules: the product type is certain, but the code
 * or another word in the name ("beef" noodles, "whitening" toothpaste) points elsewhere.
 */
const OVERRIDES: readonly Rule[] = [
  ['bolalar', words('huggies, xaggis, pampers, podguz, lalaku, babyboo, bic$, ukazka')],
  ['uy-gigiyena', words('zubnaya past, zubn past, colgate, kolgeyt, splat, opolaskiv')],
  ['demo-bakaleya', words('doshirak, lapsha, vermish, samyang, buldak, hot lunch, xot lanch')],
  [
    'demo-yog-ziravor',
    words('bulon, bulyon, zolotaya semechka, maslo podsoln, podsolnechn[a-z]* maslo, maslo oliv'),
  ],
  [
    'konserva-souslar',
    words(
      'ketchup, kechup, tuzlama, solen[a-z]* (pomidor|ogur), tushen, tushonk, skumbi, tok barg',
    ),
  ],
  ['demo-choy-shirinlik', words('chay (axmad|zelen|chern)')],
  ['demo-uy-rozgor', words('air ?wick, finish, ushastiy nyan, korm dlya, felix$')],
  ['gazaklar', words('pringles, cheers, lay ?s$, flint, bogatirsk, megachips')],
  ['bolalar', words('agush, fruto ?nya')],
  ['demo-gosht', words('sifatli tovuq')],
  ['demo-yog-ziravor', words('asian spices')],
  ['demo-choy-shirinlik', words('nesquik')],
  ['uy-gigiyena', words('silk$')],
];

/**
 * First match wins, so order matters: things that only smell or taste of food (shampoo with
 * milk, crisps with cheese) come before the food they mention.
 */
const NAME_RULES: readonly Rule[] = [
  [
    'bolalar',
    words(String.raw`
      podguznik, pampers, huggies, xaggis, lalaku, babyboo, molfix, taglik, trusiki,
      nestogen, nan$, nan optipro, nutrilak, nutrilon, similac, malyutka, agush, frutonyan,
      gerber, geber, igrushk, kukla, barbi, kubik, soska, butilochk, pustishk,
      detskaya smes, detskaya kash, detskiy, detskoe, detskie, smes molochn,
      molochnaya smes, suxaya smes, aqua baby, johnson, bolalar, chemodan, teddi, teddy,
      slaym, plastilin, raskrask, flomaster, karandash, daftar, ruchka, tetrad, lody baby,
      kippers, friso, dlya detey, lego, m+oshina, mashina, m[ao]delka, bugatti, bmw,
      transform, porsh, dodge, gelik, makvin, police, bumper, drift car, p y$, patrul,
      shinagi, avtobus, eskavat, poyez, pojar, taksi, rul$, naruto, telishk, chemadon,
      instrument \d, bloknot, marker, lineyk, qora qalam, hello kitty, roblo, puzer,
      shar sht, bisr$, my word, detskaya but,
    `),
  ],
  [
    'demo-uy-rozgor',
    words(String.raw`
      osvejitel, tualetnaya bumag, tualetniy bumag, tualetniy blok, bumag, bumajn,
      domestos, persil, ariel, tide, mif, losk, lotos, stir, kir yuv, kopum, fairy, feri,
      idish, posud, chistyash, chistin, chistol, sanlayt, sunlight, sanfor, azelit, grass,
      cif, bref, tiret, unitaz, belya, beliz, otbeliv, vanish, comfort, lenor,
      konditsioner dlya bel, yumos, silan, vernel, gubk, gupka, perchatk, qolqop, paket dlya,
      musor, folg, alyumin folga, pergament, skotch, batareyk, duracell, lampochk, svech,
      spichk, gugurt, zajigalk, odnarazv, odnorazv, stakan, tarelk, vilka, lojk, qoshiq,
      salfetk, zewa, zeva, rulon, polotents, sochiq, prishepk, shvabr, venik, supurgi,
      air wick, airwick, ayrvik, glade, gleyd, finish, somat, calgon, kalgon, niso, miso,
      emeraldo, vedro, tryapk, mochalk, xozyaystv, noski, paypo[kq], doshak, kley, super kley,
      sarimsoq ezgich, pichoq, taroz, duxi avto, antinakip, sredstvo dlya, sredstvo ot,
      raptor, rayd, ot komar, osvijitel, air freshener, xojatxona, dixlofos, lipuchk, krot$,
      ochistitel, arena dlya, clean glass, trub[iy]$, ut[ey]nok, utyonok, izalent, mikrofibr,
      mikro tolali, netkan, stre[iy]ch, strich, plyonka, multipak, permanent list, ver nel,
      oxip, poroshok, super lyuks, zubochist, shashlika, chernitel, zontik, pol latta, safos,
      uborka, garnet f, gilam, kusachka, krishka, konteyner, pemol[iy]?uks, aos$, kogoz kel,
      chistiy kaz,
    `),
  ],
  [
    'uy-gigiyena',
    words(String.raw`
      shampoo, shampu, balzam dlya, balzam op, balzam kond, kondits, gel$, jel$, milo$, mylo,
      krem milo, sovun, sabun, duru, dove, dav$, nivea, niveya, rexona, reksona, axe,
      old spice, deo, dezodor, dezador, antipersp, kolgeyt, colgate, splat, blend, lacalut,
      parodont, pasta zub, zubn, tish, chotka, shotka, shyotk, krem dlya, krem d ya, krem ot,
      krem posle, krem ruk, krem lits, krem nog, loson, lotion, maska, skrab, tonik,
      palmolive, olivia, loreal, l oreal, garnier, garniye, syoss, schauma, shauma, head,
      clear, kerasys, pantene, timotey, gliss, prokla, bella$, always, olveyz, discreet,
      naturella, libress, kotex, tampon, vatn, vata$, paxta, gillette, jilet, venus, britv,
      stanok, ustara, penka, pena dlya, kraska dlya, kraska d ya, palette, estel, lak dlya, pomad,
      blesk dlya, tush$, evelin, vlajn, nam salfetka, xushboy, parfyum, duxi, odekolon, atir,
      shower, dush, lather, soch, volos, bodi, body, aksessuar, rascheska, rezinka dlya vol,
      camay, lux$, fa$, protex, safeguard, seyfgard, dettol, antisept, septo, prezervativ,
      durex, kontex, contex, speed stick, elma$, femini, green work, uxa chist,
      vatyan, rapira, lezv, soap, elsev, balzam$, wellaf, vaselin, oral b, mil[oa]$,
      mila tualet, cheeks floss, floss, laska dlya, glitserin, agel$, evony, prima 5,
      bombochka, feramon, nos platki, posle doj,
    `),
  ],
  [
    'demo-sut',
    words(String.raw`
      morojen, maroj, muzqaymoq, muzqaimoq, plombir, eskimo,
    `),
  ],
  [
    'gazaklar',
    words(String.raw`
      chips, lays, leys, leyz, pringls, pringles, cheers, chers, cheetos, chitos, doritos, suxarik,
      suharik, grenk, flint, kirieshk, xrutka kukuruz, pop korn, popkorn, popcorn, pop corn,
      semechk, semichk, pista$, pisto, bodom, yongoq, yong oq, yer yong, araxis, arahis,
      mindal, keshyu, funduk, yadro, orexi, orex gr, kozinak, snek, snack, quritilgan,
      kuraga, izyum, mayiz, turshak, urug, jerki, jerky, sobit, magiz, gajak, shordanak,
      nachos, djinn, megachips, shariki,
    `),
  ],
  [
    'demo-ichimliklar',
    words(String.raw`
      adrenalin, red bull, redbull, flash, flesh, energ, monster, gorilla, pepsi, coca,
      koka kola, kola$, cola$, fanta, sprayt, sprite, mirinda, 7up, 7 up, schweppes, shveps,
      dr pepper, sok$, soki$, nektar, sharbat, juice, suv$, voda$, vodi$, mineral, borjomi,
      barjomi, nabeglav, nestle pure, hydrolife, gidrolife, chortoq, bonaqua, bon aqua,
      kompot, kvas, napitok, napitki, ice tea, ays ti, aysti, fuse, fyuz, lipton shaft,
      lipton limon, lipton malina, lipton al, lipton pet, lipton yashil, lipton ice, rich$,
      bliss, dena$, dinay, dobriy, ya sok, tropic, morsh, mors$, smuzi, smoothie, mojito,
      moxito, tarxun, gazirov, gazsiz, gazlangan, jele napitok, aqua$, drink, gidra,
      s pell?[ei]g, panna 0, shatoot, jaguar, dizzy, love is, barbican, essentuk, sultan, mozzi,
      kantalupa, dmek, rita$, royal pomeg, mr$, glace, morni flora, blanc bleu, zateya,
      pulpy, cappy, laimon, baskin, tetra ?pak, mojo, aloe,
    `),
  ],
  [
    'demo-choy-shirinlik',
    words(String.raw`
      chay$, choy$, choyi, tea$, axmad, ahmad, akbar, tess$, grinfild, greenfield, impra,
      alokozay, beta tea, kofe, qahva, coffee, jacobs, yakobs, nescafe, neskafe, lavazza,
      movenpick, jardin, maccoffee, makkofe, kapuchin, cappuc, latte, barista, espresso,
      kapsula, 3v1, 3 v 1, kakao napit, nesquik, neskvik, tanho, bushido, egois, maccofe,
      arabika, americano, papparich, davidoff, tchibo, garusana,
    `),
  ],
  [
    'demo-choy-shirinlik',
    words(String.raw`
      shokal, shkal, shakol, choko, shoko, milka, alpen, ritter, lindt, lindor, kinder,
      nutella, nutela, snickers, snikers, twix, tviks, mars$, bounty, baunti, kit ?kat,
      milky, milk way, mms$, m ms, skittls, skittles, roshen, raffael, rafael, roffael,
      ferrero, merci, toblerone, guylian, konfet, karamel, caramel, marmelad, zefir, xalva,
      halva, irmik, lukum, raxat, dragee, draje, jevatel, jevach, saqich, rezink, orbit,
      mentos, trident, dirol, chupa, chups, babol, bigbab, bubble, ledenets, monpans, batonchik,
      baton$, baton nodir, plitk, nabor, desert, dessert, pechen, pechini, biskvit, biscuit,
      biscol, bisko, cookie, kukis, oreo, yashkin, vafl, wafer, loacker, keks, kruassan,
      croissant, pirojn, pirog, tort, rulet, pryanik, pranik, zarqand, sushk, baranka,
      krekker, kreker, cracker, krafers, tuc$, gullon, milana, lotus, desobry, asal$, honey,
      novvot, novot, navot, murabbo, varen, djem, jem$, jam$, povidlo, dalfour, sgush, cgush,
      pastila, shirin, xolva, parvarda, pishiriq, chak chak, bexi, zvyozdoch, yubileyn,
      juravl, mishka, alenk, alyonk, babaev, rossiya, pobeda, iris$, toffi, toffee, kit kat,
      kukuruzn palochk, palochki kukuruz, petushok, krosh, choc, hazelnut, xeyzl, pralin,
      orexov, slad, donat, donut, mini rol, magnat, konti, svetlogor, jele$, jelly, jeli,
      pocky, terrys, cavendish, bounti, relkon, minios, maltes, celebrat, m m$, tic tac,
      alif, jivajk, jevajk, j r plast, wrigley, korjik, kurasan, kruasan, r[ao]gal?[ir],
      ragarik, nap[ao]l[ey], medov, muravey, baklav, paxlav, trubochk, turbochk, trayfil,
      barni, chizkek, macaron, akulchev, biscoff, bisclat, ponchik, krokant, belgian,
      belgium, swiss, confiseur, delights, carmelia, frumelad, millen, bruklin, babaisk,
      qoraqum, kulcha, aryesh, zavarnoy, bize, skazka, muborak, mina lavka, muhabbat, pikano,
      pikola, nota bum, mexxi, muza, baronski, moskovski, yublenn, kommunark, lolo, olye,
      krember, ulker, i mint, dubay, duvay, rot ?front, korner, sweet, sveet, apachi, miller,
      max fun, nestle shagay, skittel, bulichka, sea horse, grilyaj, ptitsa,
      master selection, venzi, basok,
    `),
  ],
  [
    'konserva-souslar',
    words(String.raw`
      konserv, shprot, tunets, tuna$, sardin, kilka, seld, skumbriya, tushen, tushonk,
      pashtet, fasol, goroshek, kukuruz, olivk, zaytun, maslin, marinad, marinov, tuzlama,
      solen, korni?shon, ogurts, aji[kc], adjik, ketchup, kechup, mayonez, mayanez, sous$,
      souslar, sauce, gorchits, xren, chili$, tomat, bonduel, kaviar, ikra, riga$, riga gold,
      rigagold, lecho, salat, ananas, soev, soya, soy$, achchiq, yazik gov, tolibjon, maxeev,
      maxeyev, zul[iy], monarx, heinz, jalapen, xalapen, tursusu, garimdor, peperon,
      makkajux, morkovcha, chimchi, funchoza, nori$, russkiy produkt,
    `),
  ],
  [
    'demo-gosht',
    words(String.raw`
      kolbas, kalbas, kolbos, sosisk, sasiska, sardel, servelat, salyami, doktor, varyon,
      vareno kop, vetchin, bekon, balik, basturma, gosht, go sht, myas, govyad, baran, mol$,
      qoy$, tovuq, kuri, okoroch, grudk, file$, farsh, qiyma, pelmen, chuchvar, mant[iy],
      kotlet, nagget, naget, baliq, rib[ai], losos, forel, krab, krevet, surimi, butcher,
      sherin, tim$, pk$, oxotn, kraksk, eger, vakum, karper, aristokrat, rozmetov, kazi,
      qazi, dumba,
    `),
  ],
  [
    'demo-sut',
    words(String.raw`
      molok, sut$, suti$, milk, malako, kefir, qatiq, katiq, katik, yogurt, jogurt, yagurt,
      iogurt, smetan, qaymoq, qaymaq, slivk, slivochn, sir$, siri$, sirk, sirok, cheese,
      chiz$, mozarel, mozzar, parmez, gouda, gauda, brinza, suzma, tvorog, tvoroj, ryajen,
      sariyo, masl[eo] slivoch, maslo sliv, tuxum, yayts, qurt$, kurt$, chakka, chalop,
      ayran, actimel, aktimel, dobroe, dobroye, musaffo, lactel, laktel, nestle mol, chudo,
      danon, activia, aktivi, campina, kampina, puding, pudding, prezident, president,
      hochland, xoxland, viola, maselko, essi, naturel, kamilka, toplyon, taplyon, topleno,
      bio$, grecheskiy yog, grecheski yog, lovita, prostokv, maslo 82, maslo 72,
      maslo kresty, 7 utra, margarin, sirniy, sirna, tv[ao]r[ojg], durda, taploni, donna,
      violla, philadelphia, labne, valio, svaliya, svalya, bon 82, al ?safi, suluguni,
      pishloq, ermigurt, fruttis, nejniy, aleks[ey]e?v, sovetskoe, varske, spred, afsanny,
      ozimizning,
    `),
  ],
  [
    'demo-yog-ziravor',
    words(String.raw`
      yog$, yogi$, maslo, masla, oil$, podsoln, olivkov, olive, oleyn, zaytun yog,
      kungaboqar, paxta yog, uksus, sirka, tuz$, tuzi$, sol$, salt, priprav, ziravor, murch,
      perets, zira$, kunjut, lavr, korits, dolchin, kurkuma, maggi, meggi, gallina, galina,
      rollton bulon, bulyon, bulon, kub$, knor, paprik, vanil, xamir, droj, soda, razrix,
      jelatin, krax, specia, spetsi, saima, shedroe leto, millter, novasweet,
    `),
  ],
  [
    'demo-bakaleya',
    words(String.raw`
      guruch, gurunch, ris$, rice, grech, mosh$, noxat, noxot, no xat, loviya, chechevits,
      yasmiq, un$, uni$, muka, kepak, makaron, makoron, makiz, spaget, vermish, lapsha,
      lagmon, lag mon, ugra, doshir, rollton, rolton, big bon, bigbon, kasha, kashi, ovsyan,
      ovsan, xlopya, hlopya, suli, gerkules, perlov, manka, mannaya, bulgur, kuskus, psheno,
      yorma, shakar, saxar, qand, sugar, zavtrak, suxoy zavt, hot lunch, sup$, makfa,
      barilla, pasta$, musli, muesli, myusli, granola, shtrudel muka, oltin don, nohot,
      gorox, chechivtsa, ramen, samyang, xot lanch, testo, turon, m[ae]ltir, ermak qoqi,
    `),
  ],
  [
    'demo-non',
    words(String.raw`
      non$, noni$, nonlar, xleb, bread, bulk, bulochk, lavash, batoni, baget, patir, somsa,
      toster, tost$, grissin, bake roll, lepesh, tostr, burger, sendvich, sandwich,
    `),
  ],
  [
    'demo-mevalar-sabzavotlar',
    words(String.raw`
      olma, banan, apelsin, mandarin, limon, uzum, nok$, anor, anjir, shaftoli, orik, o rik,
      gilos, qulupnay, malina, xurmo, hurmo, kivi, avokado, mango, tarvuz, qovun, qovoq,
      kartosh, piyoz, sabzi, sarimsoq, karam, pomidor, bodring, qalampir, baqlajon, kabach,
      turp, sholgom, lavlagi, ukrop, kashnich, shivit, petrush, salat barg, imbir, zanjabil,
      gribi, qoziqorin, shampinon, rayxon, luk$, bulgar, bolgar, gulkaram, mone$, chesnok,
      zelen$, marakuy, golubik, dragon, pamidor, karom, redisk, mi?yata, turup, avakado,
      cacos, kakos, artilgan,
    `),
  ],
];

export function categoryFor(name: string, classcode: string | null | undefined): TargetCategory {
  const key = latinKey(name);
  for (const [category, pattern] of OVERRIDES) if (pattern.test(key)) return category;
  const heading = hsHeading(classcode);
  if (heading !== null) {
    const byCode = HS_CATEGORIES.get(heading) ?? HS_CATEGORIES.get(heading.slice(0, 2));
    if (byCode !== undefined) return byCode;
  }
  for (const [category, pattern] of NAME_RULES) if (pattern.test(key)) return category;
  return FALLBACK_CATEGORY;
}
