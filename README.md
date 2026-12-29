# Arrg

<p><img src="docs/immagini/faro-di-notte.jpg" width="100%" alt="Di notte il fascio del faro attraversa il mare davanti a un porto, mentre tre navi con le lanterne accese passano accanto alle boe luminose."></p>

Arrg è un gioco di pirati nel browser. Si parte con una barchetta e un porto, si combatte e si commercia, e un po' alla volta si conquista un mare intero. Si gioca da soli, al computer o al telefono, anche senza connessione.

**[Gioca ad Arrg 2](https://arrg.vercel.app/v2/)** · [Prova la prima versione](https://arrg.vercel.app/) · [Avvialo sul tuo computer](#provarlo-sul-proprio-computer)

La versione 2 è un prototipo ancora in lavorazione.

## Un esperimento su Claude Opus 5.6

**Arrg 2, la nuova versione del gioco, è un esperimento sulle capacità di Claude Opus 5.6, il modello di Anthropic.** Le idee, le scelte di gioco e le prove sul campo sono di una persona. Il codice, la grafica, le musiche e i suoni li ha scritti il modello, che ha scritto anche questa pagina. È un progetto personale, non un prodotto di Anthropic.

In questa versione non ci sono immagini, modelli 3D o registrazioni da caricare: isole, navi, mostri, texture e musica nascono tutti dal codice, mentre il gioco gira. Le immagini di questa pagina sono prese dal gioco, in scene preparate apposta per farsi fotografare.

## Il giorno e la notte

Una giornata dura otto minuti. Quando cala il buio si accendono le finestre, le lanterne delle navi e quelle delle boe, e il faro comincia a girare. Ogni luce fa le sue ombre: chi passa fra due lampade ne ha due.

<table>
  <tr>
    <td width="50%"><img src="docs/immagini/villaggio-di-giorno.jpg" alt="Un villaggio di giorno: case con i tetti azzurri, una distilleria con gli alambicchi di rame e abitanti che portano ceste di frutta sulla testa."></td>
    <td width="50%"><img src="docs/immagini/villaggio-di-notte.jpg" alt="Lo stesso villaggio di notte, con le finestre accese che illuminano la sabbia e i sentieri."></td>
  </tr>
  <tr>
    <td align="center">Un villaggio di giorno</td>
    <td align="center">Lo stesso villaggio di notte</td>
  </tr>
</table>

## Le battaglie

I cannoni sparano dalle fiancate, quindi conta come ci si mette rispetto al nemico. I colpi bucano le vele e piegano gli alberi, e una nave in fiamme illumina il mare intorno a sé.

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/immagini/battaglia-di-notte.jpg">
  <img src="docs/immagini/battaglia-di-notte.webp" width="100%" alt="Battaglia notturna: una grande nave a tre alberi scambia bordate con due navi nemiche in fiamme, finché una affonda.">
</picture>
</p>

## I mostri

In mare ne vivono sette, ognuno con il suo modo di attaccare. Alcuni escono solo di giorno, come il granchio gigante, altri solo di notte. Il serpente marino e il Kraken non guardano l'orologio.

<p><img src="docs/immagini/kraken.jpg" width="100%" alt="Il Kraken, rosso ed enorme, avvolge con i tentacoli una nave a tre alberi nella notte."></p>

<table>
  <tr>
    <td width="50%"><img src="docs/immagini/medusa.jpg" alt="La medusa luminosa colpisce una nave con le sue scariche elettriche e tinge il mare di azzurro."></td>
    <td width="50%"><img src="docs/immagini/rana-pescatrice.jpg" alt="La rana pescatrice insegue una nave tenendo accesa la sua esca luminosa."></td>
  </tr>
  <tr>
    <td align="center">La medusa luminosa</td>
    <td align="center">La rana pescatrice</td>
  </tr>
</table>

## La nave

La nave cambia aspetto a ogni livello, fino al decimo, e poi continua a rinforzarsi. Nella flotta si aggiungono navi da guerra che ti seguono e mercantili che viaggiano da soli.

<p><img src="docs/immagini/livelli-della-nave.jpg" width="100%" alt="La nave ai livelli 1, 3, 5, 7 e 10, dalla barchetta a una vela alla grande nave a tre alberi: sopra di giorno, sotto di notte con le luci accese."></p>

<p align="center">I livelli 1, 3, 5, 7 e 10, di giorno e di notte</p>

## I porti e il commercio

Ogni porto ha il suo mestiere. Il grano diventa farina e poi gallette, la canna da zucchero diventa rum, il ferro diventa lingotti e poi cannoni. Le rotte dei mercantili collegano un porto all'altro, e quelle sicure continuano a rendere anche a gioco chiuso.

<p><img src="docs/immagini/porto.jpg" width="100%" alt="Una nave con le vele a strisce ormeggiata davanti a un villaggio, con i comandi di gioco e la scheda del porto."></p>

<p><img src="docs/immagini/rotta-commerciale.jpg" width="100%" alt="L'editor di una rotta commerciale: a sinistra le tappe con cosa caricare e vendere, a destra la rotta disegnata sulla mappa fra le isole."></p>

La campagna attraversa tre mari, ognuno con il suo ammiraglio da battere. Oltre l'ultimo si aprono mari sconosciuti, con regole diverse: in alcuni, per esempio, è sempre notte. La mappa è nuova a ogni partita.

## Sul telefono

Si gioca in verticale e in orizzontale. Dal menu del browser si può installare come un'app, e dopo la prima apertura funziona anche offline.

<table>
  <tr>
    <td width="33%"><img src="docs/immagini/telefono-porto.jpg" alt="Il gioco sul telefono, in verticale: la nave arriva al molo di giorno."></td>
    <td width="33%"><img src="docs/immagini/telefono-notte.jpg" alt="Il gioco sul telefono di notte: la nave passa accanto alle boe accese."></td>
    <td width="33%"><img src="docs/immagini/telefono-lavorazioni.jpg" alt="La scheda di un porto sul telefono, con il grano che diventa farina e i miglioramenti da comprare."></td>
  </tr>
</table>

## Provarlo sul proprio computer

Serve [Node.js](https://nodejs.org/).

```bash
git clone https://github.com/mattia-consiglio/arrg.git
cd arrg
npm install
npm run dev
```

Con il server avviato si aprono queste pagine:

- `http://localhost:5173/v2/index.html` è Arrg 2.
- `http://localhost:5173/catalogo.html` è il catalogo: tutti i modelli del gioco, da girare e guardare da vicino, di giorno e di notte.
- `http://localhost:5173/` è la prima versione.

Per controllare le regole e i modelli della versione 2:

```bash
npm test
```

Per provare la versione finale, che funziona anche offline, su `http://localhost:4173/v2/`:

```bash
npm run build
npm run preview
```

Il gioco parte senza audio, che si accende dalle impostazioni. Se il dispositivo fatica, lì si può scegliere la grafica «Leggera».

## Come è fatto

Arrg 2 usa TypeScript, [Three.js](https://threejs.org/) per il 3D, [React](https://react.dev/) per i pannelli e [Vite](https://vite.dev/) per la build.

- `v2/src/sim` contiene le regole, senza grafica né browser. Navi, isole e nemici sono dati in `data.ts`.
- `v2/src/render` disegna il mondo. Legge lo stato e gli eventi del gioco, non decide nulla. Le luci e le ombre della notte sono in `lights.ts`.
- `v2/src/ui` contiene comandi, pannelli e salvataggio. Le icone sono modellini di cubetti in `iconModels.ts`.
- `v2/src/catalogue` è la pagina con tutti i modelli.
- `v2/sw.template.js` diventa il service worker durante la build, con l'elenco esatto dei file per l'offline.
- `src` è la prima versione.

## La prima versione

Arrg è nato come gioco a turni su una griglia, prima di questo esperimento. Quella versione è ancora qui, giocabile, e la versione 2 non l'ha toccata.

<p><img src="docs/immagini/versione-1.jpg" width="60%" alt="La prima versione di Arrg, vista dall'alto e divisa in caselle."></p>
