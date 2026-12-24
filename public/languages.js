'use strict';

// Each row follows the order of the language selector.
const locales = ['ru','pl','en','hu','lt','lv'];
const translations = new Map(`
Настройки|Ustawienia|Settings|Beállítások|Nustatymai|Iestatījumi
Личный список|Lista prywatna|Personal list|Saját lista|Asmeninis sąrašas|Mans saraksts
Мой профиль|Mój profil|My profile|Profilom|Mano profilis|Mans profils
Фото, звание, рамка номера и рейсы|Zdjęcie, ranga, ramka i kursy|Photo, rank, plate frame and trips|Fotó, rang, keret és utak|Nuotrauka, rangas, rėmelis ir reisai|Foto, pakāpe, rāmītis un reisi
Добавить на экран «Домой»|Dodaj do ekranu głównego|Add to home screen|Kezdőképernyőre|Į pradžios ekraną|Pievienot sākuma ekrānam
Откройте меню браузера или «Поделиться» и выберите «На экран Домой».|W menu przeglądarki wybierz Dodaj do ekranu głównego.|Use the browser or Share menu to add to your home screen.|A böngésző menüjében adja hozzá a kezdőképernyőhöz.|Naršyklės meniu pridėkite prie pradžios ekrano.|Pārlūka izvēlnē pievienojiet sākuma ekrānam.
Тема|Motyw|Theme|Téma|Tema|Motīvs
Авто|Auto|Auto|Auto|Auto|Auto
Светлая|Jasny|Light|Világos|Šviesi|Gaišs
Тёмная|Ciemny|Dark|Sötét|Tamsi|Tumšs
Эффекты|Efekty|Effects|Effektek|Efektai|Efekti
Полные|Pełne|Full|Teljes|Visi|Pilni
Лёгкие|Lekkie|Lite|Egyszerű|Lengvi|Viegli
Лёгкий режим отключает анимацию и размытие. Авто учитывает настройки устройства.|Tryb lekki wyłącza animacje i rozmycie. Auto uwzględnia ustawienia urządzenia.|Lite disables animations and blur. Auto follows device preferences.|Az egyszerű mód kikapcsolja az animációt és az elmosást. Az Auto a készülék beállításait követi.|Lengvas režimas išjungia animaciją ir suliejimą. Auto seka įrenginio nuostatas.|Vieglajā režīmā nav animāciju un izplūduma. Auto ievēro ierīces iestatījumus.
Подсказки по жестам|Gesty|Gesture tips|Gesztusok|Gestų patarimai|Žestu padomi
Связь с нами|Kontakt|Contact us|Kapcsolat|Susisiekite|Kontakti
Язык|Język|Language|Nyelv|Kalba|Valoda
Уведомления о машинах|Powiadomienia o pojazdach|Vehicle notifications|Járműértesítések|Transporto pranešimai|Paziņojumi par auto
Демо-режим. Для доставки сообщений откройте приложение в Telegram.|Tryb demo. Otwórz w Telegramie, aby otrzymywać wiadomości.|Demo mode. Open in Telegram to receive messages.|Demó mód. Üzenetekhez nyissa meg a Telegramban.|Demonstracija. Pranešimams atidarykite per Telegram.|Demo režīms. Ziņām atveriet lietotni Telegram.
Напомнить в Telegram до вызова|Przypomnienie w Telegramie przed wezwaniem|Telegram reminders before call-up|Telegram-emlékeztető behívás előtt|Telegram priminimas prieš iškvietimą|Telegram atgādinājumi pirms izsaukuma
По прогнозу после ввода места в очереди|Według prognozy po wpisaniu pozycji|Based on the forecast after entering your position|A megadott hely alapján becsülve|Pagal prognozę įvedus vietą|Pēc prognozes, ievadot vietu
Машина добавлена в очередь|Pojazd dodany do kolejki|Vehicle joined the queue|Jármű a sorban|Transportas eilėje|Auto pievienots rindai
Машину вызвали в пункт пропуска|Wezwanie na przejście|Vehicle called to checkpoint|Jármű behívva|Iškviesta į punktą|Auto izsaukts uz punktu
По событиям TruckQueue. Проверяйте вызов на официальном портале.|Zdarzenia TruckQueue. Sprawdź wezwanie na oficjalnym portalu.|TruckQueue events. Verify call-up on the official portal.|TruckQueue események. Ellenőrizze a hivatalos portált.|TruckQueue įvykiai. Tikrinkite oficialiame portale.|TruckQueue notikumi. Pārbaudiet oficiālajā portālā.
Виджет в чате|Widżet na czacie|Chat widget|Csevegési widget|Pokalbio valdiklis|Čata logrīks
Бот обновляет сообщение при изменении автопарка|Bot aktualizuje wiadomość po zmianach we flocie|The bot updates a message when your fleet changes|A bot frissíti a flotta üzenetét|Botas atnaujina parko žinutę|Bots atjaunina autoparka ziņu
Звонки, номер и приглашения|Połączenia, numer i zaproszenia|Calls, number and invites|Hívások, szám és meghívók|Skambučiai, numeris ir kvietimai|Zvani, numurs un ielūgumi
30 мин|30 min|30 min|30 perc|30 min|30 min
ч|godz.|h|óra|val.|h
Выбрать фото|Wybierz zdjęcie|Choose photo|Fotó kiválasztása|Pasirinkti nuotrauką|Izvēlēties foto
Сбросить фото|Przywróć zdjęcie|Reset photo|Fotó visszaállítása|Atkurti nuotrauką|Atiestatīt foto
Имя|Imię|Name|Név|Vardas|Vārds
Звание|Ranga|Rank|Rang|Rangas|Pakāpe
Рейсы|Kursy|Trips|Utak|Reisai|Reisi
Рамка номера|Ramka tablicy|Plate frame|Rendszámkeret|Numerio rėmelis|Numura rāmītis
Классика|Klasyczna|Classic|Klasszikus|Klasika|Klasisks
Нефрит|Jadeit|Jade|Jáde|Nefritas|Nefrīts
Золото|Złota|Gold|Arany|Auksas|Zelts
Профиль хранится на этом устройстве|Profil jest zapisany na tym urządzeniu|Profile saved on this device|A profil ezen az eszközön van|Profilis šiame įrenginyje|Profils šajā ierīcē
Телефон|Telefon|Phone|Telefon|Telefonas|Tālrunis
Номер хранится на устройстве. Автодозвон не подключён.|Numer na urządzeniu. Automatyczne połączenia niedostępne.|Number stored on this device. Automated calls are unavailable.|A szám helyben tárolva. Nincs automatikus hívás.|Numeris įrenginyje. Automatiniai skambučiai neprijungti.|Numurs ierīcē. Automātiskie zvani nav pieslēgti.
Пригласить в Telegram|Zaproś w Telegramie|Invite via Telegram|Meghívás Telegramon|Pakviesti per Telegram|Uzaicināt Telegram
Открыть чат с ботом|Otwórz czat z botem|Open bot chat|Bot megnyitása|Atidaryti pokalbį|Atvērt čatu
Нажмите на номер для просмотра машины|Dotknij tablicy, aby zobaczyć pojazd|Tap a plate to see vehicle details|Érintse meg a rendszámot a részletekhez|Palieskite numerį informacijai|Pieskarieties numuram, lai skatītu auto
Потяните заголовок вниз, чтобы закрыть окно|Przeciągnij nagłówek w dół, aby zamknąć|Drag the header down to close|Húzza le a fejlécet a bezáráshoz|Tempkite antraštę žemyn, kad uždarytumėte|Velciet virsrakstu lejup, lai aizvērtu
Нажмите на время напоминания ещё раз, чтобы отключить его|Dotknij czasu ponownie, aby wyłączyć|Tap a reminder time again to turn it off|Érintse meg ismét az időt a kikapcsoláshoz|Palieskite laiką dar kartą, kad išjungtumėte|Pieskarieties laikam vēlreiz, lai izslēgtu
Разрешите боту присылать уведомления|Zezwól na wiadomości bota|Allow bot notifications|Botüzenetek engedélyezése|Leisti pranešimus|Atļaut ziņas
Разрешить|Zezwól|Allow|Engedélyez|Leisti|Atļaut
Сохранено|Zapisano|Saved|Mentve|Išsaugota|Saglabāts
Мой автопарк|Moja flota|My fleet|Flottám|Mano parkas|Mans autoparks
В автопарке|We flocie|In fleet|Flottában|Parke|Autoparkā
В очереди|W kolejce|In queue|Sorban|Eilėje|Rindā
Вызваны в ПП|Wezwane|Called|Behívva|Iškviesti|Izsaukti
Добавить машину|Dodaj pojazd|Add vehicle|Jármű hozzáadása|Pridėti transportą|Pievienot auto
Добавить|Dodaj|Add|Hozzáad|Pridėti|Pievienot
Ещё номер|Kolejny numer|Another plate|Új rendszám|Kitas numeris|Vēl numurs
Списком|Lista|List|Lista|Sąrašas|Saraksts
Добавить список|Dodaj listę|Add list|Lista hozzáadása|Pridėti sąrašą|Pievienot sarakstu
Машины|Pojazdy|Vehicles|Járművek|Transportas|Auto
В автопарке пока нет машин|Flota jest pusta|No vehicles yet|A flotta üres|Parkas tuščias|Autoparks ir tukšs
Введите номер выше, чтобы отслеживать очередь и настроить уведомления в Telegram.|Wpisz numer, aby śledzić kolejkę i ustawić powiadomienia w Telegramie.|Enter a plate above to track the queue and set up Telegram alerts.|Adjon meg rendszámot a sor követéséhez és a Telegram értesítésekhez.|Įveskite numerį eilei stebėti ir Telegram pranešimams.|Ievadiet numuru rindas izsekošanai un Telegram ziņām.
Автопарк|Flota|Fleet|Flotta|Parkas|Autoparks
Очереди|Kolejki|Queues|Sorok|Eilės|Rindas
Очереди на границе|Kolejki na granicy|Border queues|Határsorok|Eilės pasienyje|Rindas uz robežas
Мои машины на границе|Moje pojazdy na granicy|My vehicles at the border|Járműveim a határon|Mano transportas pasienyje|Mani auto uz robežas
Уведомления Telegram|Powiadomienia Telegram|Telegram alerts|Telegram értesítések|Telegram pranešimai|Telegram ziņas
вне очереди|poza kolejką|not queued|soron kívül|ne eilėje|ārpus rindas
прогноз|prognoza|forecast|becslés|prognozė|prognoze
грузовиков|ciężarówek|trucks|teherautó|vilkikų|kravas auto
Документы|Dokumenty|Documents|Dokumentumok|Dokumentai|Dokumenti
Заметка|Notatka|Note|Jegyzet|Pastaba|Piezīme
Сохранить|Zapisz|Save|Mentés|Išsaugoti|Saglabāt
Статус|Status|Status|Állapot|Būsena|Statuss
Ожидание|Oczekiwanie|Waiting|Várakozás|Laukimas|Gaidīšana
Контакты пока не настроены|Brak kontaktu|Contact details unavailable|Nincs elérhetőség|Kontaktų nėra|Nav kontaktu
Вызов всегда|Zawsze wezwanie|Always on call-up|Mindig behíváskor|Visada iškvietus|Vienmēr izsaucot
Как у всех|Domyślnie|Default|Alap|Įprastai|Noklusējums
Не оповещать|Wyłącz|Off|Ki|Išjungta|Izslēgts
Назад|Wstecz|Back|Vissza|Atgal|Atpakaļ
Закрыть|Zamknij|Close|Bezárás|Uždaryti|Aizvērt
`.trim().split('\n').map(line => {
  const values = line.split('|');
  return [values[0],values];
}));

function translateLabel(text, lang) {
  return translations.get(text)?.[locales.indexOf(lang)] ?? text;
}

const originals = new WeakMap();
function translateTree(node, lang) {
  if (node.nodeType === Node.TEXT_NODE) {
    const source = originals.get(node) || node.textContent.trim();
    if (!translations.has(source)) return;
    originals.set(node,source);
    const value = translateLabel(source,lang);
    if (node.textContent !== value) node.textContent = value;
    return;
  }
  if (node.matches?.('script, textarea, .plate, #displayName, .avatar, .choices, #minutes, #panelTitle')) return;
  for (const child of node.childNodes) translateTree(child,lang);
}
function localizeApp(lang) {
  document.documentElement.lang = lang;
  translateTree(document.body,lang);
}
new MutationObserver(records => {
  const lang = document.documentElement.lang;
  if (lang === 'ru') return;
  for (const record of records) {
    if (record.target.closest('.choices, #minutes, #panelTitle, #displayName, .avatar')) continue;
    for (const node of record.addedNodes) translateTree(node,lang);
  }
}).observe(document.body,{subtree:true,childList:true});
