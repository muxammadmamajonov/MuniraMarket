import { latinKey, type TargetCategory, words } from './yesposCatalog.ts';

/**
 * The shelves inside an aisle ("Dairy and eggs" -> "Yoghurt"). Like `categoryFor`, only used when
 * the sync creates a product: an admin's later choice is never overwritten. The first match in the
 * aisle wins; a name that says nothing stays in the aisle itself, where the whole aisle still
 * lists it. The shelves are ordinary categories: one that an admin deletes or hides is skipped.
 */
type Shelf = readonly [slug: string, pattern: RegExp];

const SHELVES: Partial<Record<TargetCategory, readonly Shelf[]>> = {
  'demo-mevalar-sabzavotlar': [
    [
      'kokatlar',
      words('zelen, kokat, myat, yalpiz, salat, ukrop, shivit, petrush, kashnich, kinza'),
    ],
    [
      'demo-sabzavotlar',
      words(String.raw`
        kartof, kartosh, piyoz, luk$, sabzi, morkov, sarimsoq, chesnok, karam, kapust, karom,
        pomidor, pamidor, bodring, ogurts, qalampir, perets, perts, bulg[ao]r, bolgar, baqlajon,
        baklajan, kabach, turp, turup, redis, redka, repa$, sholgom, lavlagi, svyokl, selderey,
        tikv, qovoq, imbir, zanjabil, grib, qoziqorin, shampin, brokkoli, gulkaram, artilgan,
      `),
    ],
    [
      'demo-mevalar',
      words(String.raw`
        olma, yablok, banan, apelsin, mandarin, limon, uzum, vinograd, nok$, grush, anor, granat,
        anjir, injir, shaftoli, persik, orik, o rik, abrikos, gilos, chereshn, qulupnay, klubnik,
        malin, xurmo, hurmo, xurma, kivi, avokado, avakado, mango, tarvuz, arbuz, qovun, dinya,
        marakuy, golubik, pitaxay, dragon, kokos, cacos, kakos, ananas,
      `),
    ],
  ],
  'demo-non': [
    [
      'lavash-sendvich',
      words('lavash, burger, sendvich, sandwich, yopgan, xot dog, hot dog, somsa'),
    ],
    [
      'non-bulochka',
      words('non$, xleb, bread, bulk, bulochk, lepyosh, lepesh, patir, baton, tost'),
    ],
  ],
  'demo-sut': [
    ['muzqaymoq', words('morojen, maroj, muzqaymoq, plombir, eskimo, movenpick, baskin')],
    ['tuxum', words('tuxum, yayts')],
    ['qurt', words('qurt, kurt$')],
    [
      'pishloq',
      words(String.raw`
        sir$, siri$, sirna, sirniy, pishloq, cheese, chiz$, krem chiz, mozar, mozzar, parmez, gouda,
        gauda, brinza, feta, hochland, xoxland, viola, violla, suluguni, philadelphia, labne,
        plavlen, prezident, president, parijel, svaliya, svalya,
      `),
    ],
    [
      'sariyog-margarin',
      words(
        'sariyo, margarin, spred, maselko, maslo, slivochnoe masl, topl[a-z]* masl, solyonoe sliv, donna',
      ),
    ],
    [
      'yogurt',
      words('yogurt, yog$, jogurt, yagurt, iogurt, ermigurt, fruttis, chudo, aktivi, activia'),
    ],
    [
      'qatiq-kefir',
      words('kefir, qatiq, katiq, katik, ryajen, ayran, chalop, bio$, prostokv, aktimel, actimel'),
    ],
    [
      'smetana-tvorog',
      words(String.raw`
        smetan, qaymoq, qaymaq, kaymak, tvorog, tvoroj, tvorojn, sirok, suzma, chakka, durda,
        varske, svejiy sir, glazir,
      `),
    ],
    [
      'sut',
      words('molok, moloch, sut$, suti$, milk, malako, slivk, toplyon, sgush, cgush, quyultir'),
    ],
  ],
  'demo-gosht': [
    ['sosiska', words('sosisk, sasiska, sardel, shpikachk, raduga, tigr')],
    [
      'kolbasa',
      words(String.raw`
        kolbas, kalbas, kolbos, servelat, salyami, vetchin, bekon, balik, basturma, sherin, pk$,
        kazi, qazi, varyon,
      `),
    ],
    [
      'yarim-tayyor',
      words(String.raw`
        chuchvar, pelmen, mant[iy], kotlet, tefteli, nagget, naget, farsh, qiyma, chibur, gosht,
        go sht, myas, tovuq, kuri, govyad, baran, file, okoroch, grud,
      `),
    ],
  ],
  'demo-bakaleya': [
    [
      'tez-tayyor',
      words(String.raw`
        doshir, rollton, rolton, big ?bon, samyang, buldak, ramen, hot lunch, xot lanch, bistrogo,
        tez tayyor, lapsha, sup$, bulyon, bulon,
      `),
    ],
    ['shakar', words('shakar, saxar, qand, sugar, vanil[a-z]* saxar')],
    [
      'nonushta',
      words(
        'kasha, kashi, ovsyan, ovsan, xlopya, gerkul, musli, muesli, granola, zavtrak, multizl',
      ),
    ],
    [
      'makaron',
      words(
        'makaron, makoron, makiz, makfa, spaget, vermish, ugra, barilla, pasta$, jayma, lagmon',
      ),
    ],
    [
      'un-xamir',
      words('un$, uni$, muka, kraxmal, droj, testo, xamir, kepak, razrix, soda$, vanil'),
    ],
    [
      'guruch-yormalar',
      words(String.raw`
        guruch, gurunch, ris$, rice, grech, mosh$, mash$, noxat, noxot, no xat, nut$, loviya,
        fasol, chechev, yasmiq, perlov, manka, mannaya, bulgur, kuskus, pshen, yorma, krupa, gorox,
      `),
    ],
  ],
  'demo-yog-ziravor': [
    ['osimlik-yogi', words('yog$, yogi$, maslo, masla, oil$, podsoln, olivk, oleyn, zolotaya sem')],
    ['tuz-sirka', words('tuz$, tuzi$, sol$, salt, uksus, sirka, soda, kislota, limon kisl')],
    [
      'ziravorlar',
      words(String.raw`
        priprav, ziravor, murch, perets, zira$, kunjut, lavr, korits, dolchin, kurkuma, maggi,
        meggi, gallina, galina, knor, paprik, vanil, xamir, droj, testo, jelatin, specia, spetsi,
        imbir, mak$, asian, somsa, zamenitel, pasta, razrix,
      `),
    ],
  ],
  'demo-ichimliklar': [
    [
      'energetik',
      words(String.raw`
        energ, adrenalin, red bull, redbull, flash, flesh, gorilla, monster, jaguar, dizzy, plus 18,
        quvvat,
      `),
    ],
    [
      'sutli-qahvali',
      words(String.raw`
        kofe$, kofeyn[iy]y, coffee, maccof, latte, cappuc, kapuchin, molochn, moloko$, nesquik,
        ermigurt, baskin, kokteyl, milk, chortoq (cap|lat|esp),
      `),
    ],
    [
      'sovuq-choy',
      words(String.raw`
        chay$, choy, lipton, fuse, ays$, ice tea, ceylon, romashk, zelyoniy chay, holodn, xolodn,
        napitok so vkusom (persik|mango i rom), tea$,
      `),
    ],
    [
      'gazli-ichimlik',
      words(String.raw`
        coca, cola, kola$, koka, pepsi, fanta, sprayt, sprite, mirinda, 7up, 7 up, ou7, schweppes,
        dr pepper, chernogolovka, buratino, limonad, tarxun, dyushes, mojito, moxito, laimon,
        kvas, natax?tari, barbican, montella, b ?fresh, dmek, mr$, love is, kinza, mozzi, noisy,
        shatoot, royal, garden, milliy, zateya, morni flora, borjomi (so|yabl|grush|tarx), malt,
      `),
    ],
    [
      'suv',
      words(String.raw`
        suv$, suvi$, voda$, vodi$, mineral, borjomi, barjomi, nabeg, nestle pure, hydrolife,
        gidrolife, chortoq, bon ?aqua, evian, essentuk, bio life, viko suv, blanc bleu, pitev,
        s pell, panna, gazsiz,
      `),
    ],
    [
      'demo-sharbatlar',
      words(String.raw`
        sok$, soki$, sochn, nektar, sharbat, juice, dinay, dena$, bliss, dobriy, rich$, viko, cappy,
        pulpy, santal, yippy, rita$, aloe, sultan, moskovsk, kompot, mors$, smuzi,
        mango, ananas, mani$, nico, tropic, yurtim, s 4 mes,
      `),
    ],
  ],
  'demo-choy-shirinlik': [
    [
      'qahva-kakao',
      words(String.raw`
        kofe$, kofeyn, qahva, coffee, jacobs, yakobs, nescafe, neskafe, lavazza, jardin, maccof,
        makkofe, kapuchin, cappuc, latte, barista, espress, americano, kapsul, 3v1, 3 v 1, kakao,
        nesquik, neskvik, tanho, bushido, egois, arabika, papparich, davidoff, tchibo, frima,
        bold$, slivki sux, goryachiy shok,
      `),
    ],
    [
      'saqich-draje',
      words(String.raw`
        jevat, jevach, jivat, saqich, rezink, orbit, mentos, trident, dirol, bubble, babol, bigbab,
        love is, tic tac, leden, monpans, chupa, chups, karamel chupa, draje, shokoladnoe draje,
        skittl, stimorol, wrigley, i mint, konfeti (mentos|i mint),
      `),
    ],
    [
      'choy',
      words(String.raw`
        chay$, choy$, choyi, tea$, axmad, ahmad, akbar, tess$, grinfild, greenfield, impra, alokozay,
        beta tea, karkade, ko ?k choy, qora choy,
      `),
    ],
    [
      'asal-murabbo',
      words(String.raw`
        asal$, myod, mod$, honey, varen, murabbo, djem, jem$, jam$, povidlo, dalfour, sgush, cgush,
        nutella, nutela, pasta$, (shokoladn|orexov)[a-z]* past, moloko sg, quyultir,
      `),
    ],
    [
      'milliy-shirinlik',
      words(String.raw`
        navvot, novot, navot, novvot, xalva, xolva, halva, parvard, chak chak, paxlav, baklav,
        pashmak, lukum, raxat, teshik, tishik, kokandsk, kozinak, irmik, krokant,
      `),
    ],
    ['zefir-marmelad', words('marmelad, zefir, marshm, pastil, jele$, jelly, jeli, frumelad')],
    [
      'tort-pirojniy',
      words(String.raw`
        tort, pirojn, keks, cake, biskvitn[a-z]* (torta?|rulet|olad|piroj), oladi, rulet, kruass,
        croissant, chizkeyk, cheesecake, chizkek, ponchik, donat, donut, vipech, barni, pirog,
        brauni, brownie, zavarn, makaron, macaron, maffin, sdobn, rogal, pishiriq, tiramisu,
      `),
    ],
    ['vafli', words('vafl, vafel, wafer, loacker, trubochk, gofr, konafetto')],
    [
      'pechenye',
      words(String.raw`
        pechen, pechini, biskvit, biscuit, biscol, bisko, cookie, kukis, oreo, kreker, krekker,
        cracker, tuc$, pryanik, pranik, sushk, baranka, barank, xlebts, tarall, palochk, ovsyan,
        kulcha, korjik, yubileyn, kommunark, petit, gullon, lotus, biscoff, desobry, galet, solomk,
        solyon,
      `),
    ],
    [
      'batonchik',
      words(String.raw`
        batonchik, shokoladn[a-z]* batonch, baton$, snickers, snikers, twix, tviks, mars$, bounty, baunti, kit ?kat, milky,
        nuts$, picnic, piknik, alpen ?gold batonch, max fun baton, protein,
      `),
    ],
    [
      'konfet',
      words(String.raw`
        konfet, shokoladn[a-z]* (konfet|yayts), ptich, karamel, caramel, kinder, raffael, rafael, ferrero, merci, toblerone, guylian,
        nabor, roshen, toffi, toffee, iris$, tryufel, trayfil, pralin, celebrat, maltes, m m$,
        relkon, mishka, qoraqum, bruklin, syurpriz, siurpriz, advent, lindor, lolo, korzina, grilyaj,
        trufel, deya, mexxi, pikola, balam, venzi,
      `),
    ],
    [
      'shokolad',
      words(String.raw`
        shokol, shakol, choko, shoko, milka, alpen, ritter, lindt, dubay, plitk, plitoch, choc, dave,
        millen, bucheron, felicita,
      `),
    ],
  ],
  'konserva-souslar': [
    ['mayonez', words('mayonez, mayanez')],
    [
      'osiyo-taomlari',
      words(
        'kimchi, chimchi, nori, funchoza, morkov po, aroy, asifood, soev, soya, soy$, chim chim, sushi',
      ),
    ],
    [
      'ketchup-sous',
      words(String.raw`
        ketchup, kechup, sous$, souslar, sauce, gorchits, xren, adjik, ajik, tomatn[a-z]* past, zapravk, chili$, ostriy, monarx, maxeev, tolibjon,
      `),
    ],
    ['sabzavot-konserva', words('ikra (bakla|kabach|ovosh)')],
    [
      'baliq-konserva',
      words(String.raw`
        shprot, tunets, tuna$, sardin, kilk, seld, skumbri, losos, forel, ikra, kaviar, baliq, rib[ain],
        riga, seledk, treska, file, preserv,
      `),
    ],
    [
      'gosht-konserva',
      words('tushen, tushyon, tushonk, pashtet, govyad, yazik, gosht, kuri, svinin, konina, tovuq'),
    ],
    [
      'meva-konserva',
      words('ananas, varen, djem, jem$, murabbo, jele, persik, kompot, vishn, mango, olcha'),
    ],
    [
      'sabzavot-konserva',
      words(String.raw`
        ogurts, pomidor, solen, tuzlama, marin, kukuruz, makkaj, goroshek, fasol, olivk, zaytun,
        maslin, shampin, kapust, morkov, assorti, lecho, salat, perets, xalapen, jalapen, konserv,
        kvashen, bodring, tomat, zelyoniy, sneki, garimdor,
      `),
    ],
  ],
  gazaklar: [
    ['popkorn', words('popkorn, pop korn, popcorn, pop corn, kukuruzn, xrutka')],
    ['suxarik', words('suxarik, suharik, grenk, flint, kirieshk, xlebn, qotgan')],
    [
      'pista-semechka',
      words('semechk, semichk, semya, bogatirsk, tikven, pisto? kung, magiz, jinn'),
    ],
    [
      'yongoq-quruq-meva',
      words(String.raw`
        pista, fistash, bodom, yongoq, yong oq, araxis, arahis, mindal, keshyu, funduk, yadr, orex,
        gretsk, turshak, kuraga, izyum, mayiz, quritilgan, batonchik, urug, sobit, shordanak, skazka,
      `),
    ],
    [
      'chips',
      words(
        'chips, lays, leys, lay s, pringl, cheers, cheetos, chitos, doritos, nachos, gajak, gajjak, snek',
      ),
    ],
  ],
  bolalar: [
    [
      'taglik',
      words('podguz, pampers, huggies, xaggis, taglik, trusik, lalaku, babyboo, molfix, pelyonk'),
    ],
    [
      'maktab-ijod',
      words(String.raw`
        tetrad, daftar, ruchka, karandash, marker, flomaster, lineyk, bloknot, raskrask,
        plastilin, ukazk, bic$, qalam, albom, kraski, my word, penal,
      `),
    ],
    [
      'bolalar-ovqati',
      words(String.raw`
        molochn, smes, nestogen, nan$, nutrilak, nutrilon, similac, malyutk, agush, fruto ?nya,
        gerber, geber, kasha, pyure, sok$, frukt, yabloch, bezlaktoz, friso, kippers, ovosh, tvorojok,
        pechenye, pechene, detsk[a-z]* (voda|chay|pyur),
      `),
    ],
    [
      'bolalar-parvarishi',
      words(String.raw`
        soska, sosk, butilochk, pustishk, krem, shampun, milo, pena, prisipk, maslo dlya, gel$,
        johnson, lody baby, salfetk, bodi, odejd, zubn, aqua baby, detsk[a-z]* (milo|shamp),
      `),
    ],
    [
      'oyinchoqlar',
      words(String.raw`
        igrush, igrov, kukl, konstrukt, lego, barbi, slaym, mashin, m+oshin, model, avtobus, teddy,
        teddi, mishk, robot, shar$, sharik, shari$, pistolet, kubik, puzer, puzir, mexanich, nabor,
        samolyot, poezd, trakt, maska, oyinchoq,
      `),
    ],
  ],
  'uy-gigiyena': [
    [
      'ogiz-parvarishi',
      words(String.raw`
        zubn, tish, colgate, kolgeyt, splat, opolaskiv, lacalut, parodont, oral b, floss, zub$,
        chotka, shotka, shyotk[a-z]* zub, green3,
      `),
    ],
    [
      'ayollar-gigiyenasi',
      words(String.raw`
        prokladk, ejednev, tampon, always, olveyz, discreet, naturella, natur?ell, libress, kotex,
        bella$, jensk[a-z]* (proklad|gigien), gigienichesk[a-z]* prok, femini, nochnie, molped,
      `),
    ],
    [
      'soqol-olish',
      words(
        'gillette, jilet, venus, brit, stanok, penka? dlya brit, rapira, lezv, pena dlya, kasset, posle brit, soqol, arko',
      ),
    ],
    [
      'soch-boyogi',
      words(
        'krask, krem krask, palette, estel, garnier color, syoss color, xna$, wellaton, boyoq, kaskad kr',
      ),
    ],
    [
      'soch-parvarishi',
      words(String.raw`
        shampun, shampoo, shampu, [a-z]+( [a-z]+)? shampun, balzam, konditsion, maska dlya vol, lak dlya vol, wellaf, taft,
        head shoul, clear, pantene, kerasys, elsev, gliss, syoss, schauma, dlya volos, soch,
        lamin, rascheska, rascheski, rezinka dlya vol,
      `),
    ],
    [
      'dezodorant-atir',
      words(String.raw`
        dezodor, dezador, deodor, antipersp, rexona, reksona, axe, old spice, speed stick, duxi,
        odekolon, tualetnaya voda, parfyum, atir, bodi sprey, body spray,
      `),
    ],
    [
      'dush-geli',
      words(
        'gel dlya dush, dlya dush, shower, dush, gel uxod, bombochka, pena dlya vann, sol dlya vann, skrab dlya tel',
      ),
    ],
    [
      'sovun',
      words(
        'milo$, mylo, [a-z]+ (gel|krem) milo, sovun, sabun, krem milo, soap, duru, safeguard, dettol, protex, camay, lux$',
      ),
    ],
    [
      'yuz-tana',
      words(String.raw`
        krem, loson, lotion, mitsell, tonik, skrab, vazelin, vaselin, pomad, blesk, tush$, maska,
        uvlajn, penka, piling, glitserin, gigienich[a-z]* pomad, balzam dlya gub, zashit, pitatel,
        uxod, snyatiya laka, depilyator, agel, feramon, gel$, jidkiy, sprey, romashk,
      `),
    ],
    [
      'paxta-salfetka',
      words(
        'vatn, vatni, vata$, paxta, salfetk, nos plat, bumajn, prezerv, durex, kontex, contex, plastir, palochk',
      ),
    ],
  ],
  'demo-uy-rozgor': [
    ['uy-mayda', words('gubka dlya uxoda, shelochn[a-z]* batar, chernitel, kley, shyotka')],
    [
      'havo-xushboylagich',
      words(
        'osvejitel vozdux, osvejitel, air ?wick, febreze, glade, eletto, provence, air fresh, xushboylagich',
      ),
    ],
    [
      'qogoz-mahsulotlari',
      words(String.raw`
        tualetnaya bumag, bumajn, bumag, salfetk, polotents, zewa, zeva, nosov, qogoz, vlajn, suxie salf,
        gigienichesk,
      `),
    ],
    [
      'idish-yuvish',
      words(String.raw`
        [a-z]+ dlya (mitya )?posud, fairy, feri, aos$, idish yuv, finish, somat, gubk[ai], mochalk,
        metallichesk[a-z]* (gub|moch),
      `),
    ],
    [
      'kir-yuvish',
      words(String.raw`
        stiral, stirk, poroshok, persil, ariel, tide, losk, kopum, lenor, vernel, perwoll, yumos,
        konditsioner, beli?z, otbeliv, gel (dlya stir|persil), vanish, pyatnov, oxi, kapsul, kir yuv, calgon, kalgon, granul,
        silan, xozyaystvenn[a-z]* mil, bavi, sinka, ushast,
      `),
    ],
    [
      'tozalash',
      words(String.raw`
        chistyash, chistin, chistol, chistyol, sredstvo, domestos, bref, unitaz, tiret, antijir,
        anti jir, azelit, grass, ochistitel, cif, polirol, dos gel, krot$, antinakip, belizna, shyoloch,
        shelochn, steklo, utyonok, utenok, moyush, gel$, sanfor, jidkost, mikrofibr, tryapk, tkan,
        shvabr, venik, perchatk, musor, paket, dixlofos, lipuchk, vedro, universal,
      `),
    ],
    [
      'oshxona-buyumlari',
      words(String.raw`
        plyonk, folg, alyumin[a-z]* folg, odnorazoviy, odnorazovie (stak|tar|vil|loj), stakan, tarelk, vilk, lojk, konteyner, krishk, posud, zubochist,
        palochk, skatert, stretch, streych, pergament, nabor posud, oresh, trubochk, niso,
      `),
    ],
    [
      'uy-mayda',
      words(String.raw`
        batareyk, skotch, kley, superkley, izolent, zajigalk, spichk, lampochk, svech, noski, zont,
        kusachk, shyotka, sonifer, permanent, prishepk, sglux,
      `),
    ],
  ],
};

/**
 * The shelf of a product inside `category`, or `null` when its name does not say. What the name
 * begins with wins over what it mentions later: "biscuits with jam" are biscuits.
 */
export function shelfFor(category: TargetCategory, name: string): string | null {
  const key = latinKey(name);
  const shelves = SHELVES[category] ?? [];
  const shelf =
    shelves.find(([, pattern]) => key.search(pattern) === 0) ??
    shelves.find(([, pattern]) => pattern.test(key));
  return shelf?.[0] ?? null;
}

/** Every shelf slug the rules can answer, by aisle. */
export const SHELF_SLUGS: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(SHELVES).map(([category, shelves]) => [
    category,
    [...new Set(shelves.map(([slug]) => slug))],
  ]),
);
