// SPDX-License-Identifier: AGPL-3.0-only
// The photo guide always demonstrates the floor lamp, independently of the exercise.
const steps = ['mark', 'link', 'preview', 'activate'];
const examples = {
  de: {
    title: 'Eine Lampe im Foto einrichten', photos: 'Fotoanleitung', interactive: 'Selbst ausprobieren',
    loading: 'Das Tagesfoto wird geladen…', failed: 'Das interaktive Beispiel ist nicht verfügbar. Die Bilder zeigen dir die Einrichtung.',
    label: 'Beispielwohnzimmer · Screenshots', tour: 'Zur Tour', back: 'Zurück', next: 'Weiter', install: 'System wählen',
    mark: ['Stehlampe markieren',
      'Auf dem Tagesfoto markierst du den Schirm rechts am Sofa und verschiebst den Punkt bei Bedarf.',
      'Ein gelber Ring mit der Nummer 1 zeigt auf den Lampenschirm am rechten Ende des Sofas.'],
    link: ['Gerät zuordnen',
      'Unter „Geräte“ wählst du für Punkt 1 die Stehlampe aus Home Assistant.',
      'Punkt 1 ist mit „Stehlampe · light.floor_lamp“ verknüpft.'],
    preview: ['Abendlicht vergleichen',
      'Die Vorschau ändert nur die Helligkeit im Bild und sendet keine Gerätebefehle.',
      'Links das aktuelle Raumbild, rechts die Abendvorschau mit warmem Licht über dem Sofa.'],
    activate: ['Erst zu Hause aktivieren',
      'Mit „Bisheriges Bild wiederherstellen“ kehrst du zur vorherigen Bildansicht des Raums zurück.',
      'Unter dem Abendbild stehen die Stehlampe und die Auswahl „Zurück“ oder „Für diesen Raum aktivieren“.'],
  },
  en: {
    title: 'Set up a light in the photo', photos: 'Photo guide', interactive: 'Try it yourself',
    loading: 'Loading the daylight photo…', failed: 'The interactive example is unavailable. Follow the setup steps in these screenshots.',
    label: 'Sample living room · Screenshots', tour: 'Back to tour', back: 'Back', next: 'Next', install: 'Choose your system',
    mark: ['Mark the floor lamp',
      'In the daylight photo, mark the shade to the right of the sofa and drag the marker to adjust it.',
      'A yellow ring numbered 1 marks the lampshade at the right end of the sofa.'],
    link: ['Link the device',
      'Under “Devices”, select your Home Assistant floor lamp for marker 1.',
      'Marker 1 is linked to “Floor lamp · light.floor_lamp”.'],
    preview: ['Compare the evening light',
      'The preview changes only the brightness in the picture and sends no device commands.',
      'The current picture is on the left. The evening preview on the right shows a warm glow over the sofa.'],
    activate: ['Activate only at home',
      'Choose “Restore previous picture” to see the room as it appeared in the previous picture.',
      'Below the evening view, the floor lamp is listed above “Back” and “Enable for this room”.'],
  },
  fr: {
    title: 'Configurer une lampe sur la photo', photos: 'Guide en images', interactive: 'Essayer',
    loading: 'Chargement de la photo de jour…', failed: 'L’exemple interactif est indisponible. Ces captures d’écran montrent les étapes de configuration.',
    label: 'Salon témoin · Captures d’écran', tour: 'Reprendre la visite', back: 'Retour', next: 'Suivant', install: 'Choisir mon système',
    mark: ['Repérer le lampadaire',
      'Sur la photo de jour, marquez l’abat-jour à droite du canapé et déplacez le point si nécessaire.',
      'Un cercle jaune portant le numéro 1 indique l’abat-jour à droite du canapé.'],
    link: ['Associer l’appareil',
      'Dans « Appareils », associez le point 1 au lampadaire de Home Assistant.',
      'Le point 1 est associé à « Lampadaire · light.floor_lamp ».'],
    preview: ['Comparer l’éclairage du soir',
      'L’aperçu modifie uniquement la luminosité de l’image et n’envoie aucune commande aux appareils.',
      'À gauche, l’image actuelle. À droite, l’aperçu du soir avec une lumière chaude au-dessus du canapé.'],
    activate: ['Activer chez vous uniquement',
      'Avec « Restaurer l’image précédente », vous retrouvez la vue précédente de la pièce à l’écran.',
      'Sous la vue du soir, le lampadaire figure au-dessus de « Retour » et « Activer pour cette pièce ».'],
  },
  it: {
    title: 'Configura una lampada nella foto', photos: 'Guida per immagini', interactive: 'Prova tu',
    loading: 'Caricamento della foto diurna…', failed: 'L’esempio interattivo non è disponibile. Segui i passaggi nelle schermate.',
    label: 'Soggiorno di esempio · Schermate', tour: 'Torna al tour', back: 'Indietro', next: 'Avanti', install: 'Scegli il sistema',
    mark: ['Segna la piantana',
      'Nella foto diurna, segna il paralume a destra del divano e sposta il punto se necessario.',
      'Un cerchio giallo con il numero 1 indica il paralume a destra del divano.'],
    link: ['Associa il dispositivo',
      'In «Dispositivi», associa il punto 1 alla piantana di Home Assistant.',
      'Il punto 1 è associato a «Piantana · light.floor_lamp».'],
    preview: ['Confronta la luce serale',
      'L’anteprima cambia solo la luminosità dell’immagine e non invia comandi ai dispositivi.',
      'A sinistra l’immagine attuale, a destra l’anteprima serale con una luce calda sopra il divano.'],
    activate: ['Attiva solo a casa',
      'Con «Ripristina immagine precedente» torni alla visualizzazione precedente della stanza sullo schermo.',
      'Sotto la vista serale, la piantana è elencata sopra «Indietro» e «Attiva in questa stanza».'],
  },
  es: {
    title: 'Configura una lámpara en la foto', photos: 'Guía visual', interactive: 'Pruébalo',
    loading: 'Cargando la foto de día…', failed: 'El ejemplo interactivo no está disponible. Las capturas muestran los pasos de la configuración.',
    label: 'Salón de ejemplo · Capturas de pantalla', tour: 'Volver al recorrido', back: 'Atrás', next: 'Siguiente', install: 'Elegir sistema',
    mark: ['Marcar la lámpara de pie',
      'En la foto de día, marca la pantalla a la derecha del sofá y mueve el punto si hace falta.',
      'Un círculo amarillo con el número 1 señala la pantalla de la lámpara a la derecha del sofá.'],
    link: ['Vincular el dispositivo',
      'En «Dispositivos», asigna al punto 1 la lámpara de pie de Home Assistant.',
      'El punto 1 está vinculado a «Lámpara de pie · light.floor_lamp».'],
    preview: ['Comparar la luz al atardecer',
      'La vista previa solo cambia el brillo de la imagen y no envía órdenes a los dispositivos.',
      'A la izquierda está la imagen actual y a la derecha la vista previa al atardecer con luz cálida sobre el sofá.'],
    activate: ['Activar solo en casa',
      'Con «Restaurar imagen anterior» vuelves a ver la imagen anterior de esta sala.',
      'Bajo la vista del atardecer aparece la lámpara de pie junto a «Atrás» y «Activar en esta sala».'],
  },
  nl: {
    title: 'Een lamp instellen op de foto', photos: 'Fotogids', interactive: 'Zelf proberen',
    loading: 'De dagfoto wordt geladen…', failed: 'Het interactieve voorbeeld is niet beschikbaar. De schermafbeeldingen laten zien hoe je de lamp instelt.',
    label: 'Voorbeeldwoonkamer · Schermafbeeldingen', tour: 'Terug naar de rondleiding', back: 'Terug', next: 'Volgende', install: 'Systeem kiezen',
    mark: ['De staande lamp markeren',
      'Markeer op de dagfoto de lampenkap rechts van de bank en verschuif het punt als dat nodig is.',
      'Een gele cirkel met nummer 1 wijst de lampenkap rechts van de bank aan.'],
    link: ['Het apparaat koppelen',
      'Kies bij ‘Apparaten’ voor punt 1 de staande lamp uit Home Assistant.',
      'Punt 1 is gekoppeld aan ‘Staande lamp · light.floor_lamp’.'],
    preview: ['Het avondlicht vergelijken',
      'Het voorbeeld verandert alleen de helderheid van de foto en stuurt geen opdrachten naar apparaten.',
      'Links staat de huidige kamerfoto, rechts het avondbeeld met een warme gloed boven de bank.'],
    activate: ['Alleen thuis activeren',
      'Met ‘Vorige afbeelding herstellen’ zie je weer de vorige afbeelding van deze kamer.',
      'Onder het avondbeeld staat de staande lamp boven ‘Terug’ en ‘Activeren voor deze kamer’.'],
  },
  pl: {
    title: 'Skonfiguruj lampę na zdjęciu', photos: 'Instrukcja obrazkowa', interactive: 'Wypróbuj',
    loading: 'Wczytywanie zdjęcia dziennego…', failed: 'Przykład interaktywny jest niedostępny. Zrzuty ekranu pokazują kolejne kroki konfiguracji.',
    label: 'Przykładowy salon · Zrzuty ekranu', tour: 'Wróć do prezentacji', back: 'Wstecz', next: 'Dalej', install: 'Wybierz system',
    mark: ['Zaznacz lampę stojącą',
      'Na zdjęciu dziennym zaznacz klosz po prawej stronie kanapy i w razie potrzeby przesuń punkt.',
      'Żółty okrąg z numerem 1 wskazuje klosz lampy po prawej stronie kanapy.'],
    link: ['Przypisz urządzenie',
      'W sekcji „Urządzenia” przypisz do punktu 1 lampę stojącą z Home Assistant.',
      'Punkt 1 jest powiązany z urządzeniem „Lampa stojąca · light.floor_lamp”.'],
    preview: ['Porównaj wieczorne oświetlenie',
      'Podgląd zmienia tylko jasność zdjęcia i nie wysyła poleceń do urządzeń.',
      'Po lewej widać obecne zdjęcie, a po prawej wieczorny podgląd z ciepłym światłem nad kanapą.'],
    activate: ['Włącz dopiero w domu',
      'Wybierz „Przywróć poprzedni obraz”, aby ponownie zobaczyć poprzedni widok pokoju na ekranie.',
      'Pod wieczornym widokiem widać lampę stojącą oraz opcje „Wstecz” i „Włącz w tym pokoju”.'],
  },
  pt: {
    title: 'Configura um candeeiro na foto', photos: 'Guia em imagens', interactive: 'Experimentar',
    loading: 'A carregar a foto diurna…', failed: 'O exemplo interativo não está disponível. As capturas de ecrã mostram os passos da configuração.',
    label: 'Sala de exemplo · Capturas de ecrã', tour: 'Voltar à visita', back: 'Voltar', next: 'Seguinte', install: 'Escolher sistema',
    mark: ['Marcar o candeeiro de pé',
      'Na foto diurna, marca o abat-jour à direita do sofá e ajusta a posição do ponto se necessário.',
      'Um círculo amarelo com o número 1 assinala o abat-jour à direita do sofá.'],
    link: ['Associar o dispositivo',
      'Em «Dispositivos», associa o ponto 1 ao candeeiro de pé do Home Assistant.',
      'O ponto 1 está associado a «Candeeiro de pé · light.floor_lamp».'],
    preview: ['Comparar a luz ao anoitecer',
      'A pré-visualização só altera o brilho da imagem e não envia comandos aos dispositivos.',
      'À esquerda está a imagem atual e à direita a pré-visualização ao anoitecer com uma luz quente sobre o sofá.'],
    activate: ['Ativar só em casa',
      'Com «Restaurar imagem anterior» voltas a ver a imagem anterior desta divisão.',
      'Sob a imagem ao anoitecer, o candeeiro de pé aparece acima de «Voltar» e «Ativar nesta divisão».'],
  },
};

// One frame per visit. Switching to screenshots or to system selection keeps it mounted.
export function createExample(panel, { locale, demoSrc, lightId, showInstall, close, onReady }) {
  const guide = document.getElementById('example-guide');
  const url = new URL(demoSrc, location.href);
  url.hash = '';
  url.searchParams.delete('presentation');
  url.searchParams.delete('idle');
  url.searchParams.set('setup', 'first-light');
  url.searchParams.set('lang', locale);
  url.searchParams.set('selected', ['read', 'table', 'tv', 'globe'].includes(lightId) ? lightId : '');

  panel.innerHTML = `<span id="example-title" hidden></span>
    <p id="example-status" role="status"></p>
    <div class="light-example" hidden>
      <div class="example-copy" aria-live="polite" aria-atomic="true">
        <div class="eyebrow"><span></span><span class="example-count"></span></div>
        <h2></h2>
        <p></p>
      </div>
      <img alt="">
      <div class="example-actions">
        <button type="button" class="text-button"></button>
        <button type="button" class="primary"></button>
      </div>
    </div>`;
  const status = panel.querySelector('#example-status');
  const photos = panel.querySelector('.light-example');
  const image = photos.querySelector('img');
  const back = photos.querySelector('.text-button');
  const next = photos.querySelector('.primary');
  const frame = document.createElement('iframe');
  frame.id = 'first-light';
  frame.src = url.href;
  let position = 0, ready = false, failed = false;

  function display(index) {
    position = index;
    const words = examples[locale];
    const step = steps[index];
    const [title, caption, alt] = words[step];
    photos.querySelector('.eyebrow span').textContent = words.label;
    photos.querySelector('.example-count').textContent = `${index + 1} / ${steps.length}`;
    photos.querySelector('h2').textContent = title;
    photos.querySelector('p').textContent = caption;
    image.alt = alt;
    image.src = new URL(`../media/first-light/${locale}-${step}.webp`, import.meta.url).href;
    back.textContent = '← ' + (index ? words.back : words.tour);
    next.textContent = (index === steps.length - 1 ? words.install : words.next) + ' →';
    panel.scrollTop = 0;
  }

  function render() {
    const words = examples[locale];
    panel.querySelector('#example-title').textContent = frame.title = words.title;
    guide.hidden = failed;
    guide.textContent = photos.hidden ? words.photos : words.interactive;
    status.hidden = !failed && (ready || !photos.hidden);
    status.textContent = status.hidden ? '' : failed ? words.failed : words.loading;
    frame.hidden = !photos.hidden;
    frame.inert = !ready;
    if (!photos.hidden) display(position);
    if (ready && !failed && !panel.hidden && !frame.hidden && panel.closest('dialog').open) onReady();
  }

  function toggleGuide() {
    photos.hidden = !photos.hidden;
    render();
  }

  function fallback() {
    clearTimeout(timer);
    failed = true;
    frame.remove();
    photos.hidden = false;
    render();
  }

  function sendLocale() {
    frame.contentWindow?.postMessage({ source: 'hauser-story', type: 'locale', locale }, location.origin);
  }

  function receive(event) {
    if (failed || event.origin !== location.origin || event.source !== frame.contentWindow ||
        event.data?.source !== 'hauser-first-light') return;
    const { type } = event.data;
    // Keep a late rendering failure for the return from the guide or system chooser.
    if (type === 'error') return fallback();
    if (type === 'ready' && !ready) {
      clearTimeout(timer);
      ready = true;
      if (url.searchParams.get('lang') !== locale) sendLocale();
      render();
    }
    if (!ready || panel.hidden || frame.hidden || !panel.closest('dialog').open) return;
    if (type === 'install') showInstall();
    if (type === 'close') close();
  }

  back.addEventListener('click', () => position ? display(position - 1) : close());
  next.addEventListener('click', () => position === steps.length - 1 ? showInstall() : display(position + 1));
  guide.addEventListener('click', toggleGuide);
  window.addEventListener('message', receive);
  const timer = setTimeout(fallback, 20000);
  render();
  panel.append(frame);

  return {
    setLocale(code) {
      if (locale === code) return;
      locale = code;
      if (ready && !failed) sendLocale();
      render();
    },
    destroy() {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      guide.removeEventListener('click', toggleGuide);
      guide.hidden = true;
      panel.replaceChildren();
    },
  };
}
