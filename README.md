# luanabagnasco/social

Post Instagram automatici dalle serie pubblicate su [luanabagnasco.ch](https://luanabagnasco.ch), via Buffer.

## Come funziona

Ogni domenica la GitHub Action **Post Instagram**:

1. legge le serie pubblicate dalla repo `luanabagnasco/site` (testo social, opere con social sì);
2. prepara per ogni opera l'immagine del post, **senza bordo**: l'opera intera, larga 1080 px, nella sua proporzione (`tele/<serie>/<opera>.jpg`). Instagram accetta solo proporzioni fra 4:5 e 1.91:1: il fondo del sito compare solo dove l'opera esce da questi limiti (per esempio due strisce sottili ai lati delle opere in 3:4). Nei caroselli tutte le slide hanno la stessa forma: quella comune della serie, oppure 4:5 se le opere differiscono (`tele/<serie>/carosello/`);
3. programma su Buffer i post delle **due settimane successive** negli slot liberi: lunedì, mercoledì, venerdì alle 19:00 (ora di Zurigo).

Regole:

- il lunedì un **carosello** della serie (le opere mostrate sul sito), gli altri giorni un'**opera singola**;
- i caroselli seguono l'ordine della pagina Work; una serie nuova sul sito passa in cima alla coda;
- le opere singole di una serie escono almeno una settimana dopo il suo carosello, a rotazione fra le serie, mai la stessa serie due volte di fila;
- didascalia: riga del titolo («Serie · Ciclo · Anno»; nei post singoli prima il titolo dell'opera), il testo social della serie, poi tecnica · misure (altezza × larghezza) · edizione, come sul sito. I crediti delle immagini di origine restano sul sito;
- uno slot con un post già programmato (anche messo a mano in Buffer) viene lasciato com'è;
- al massimo 10 post programmati alla volta (limite del piano gratuito di Buffer);
- finito il giro di tutte le serie e opere, si ricomincia.

Le serie con i social spenti nel compilatore (oggi Seeds) non escono.

## File

```
automazione/config.json   canale, slot, data d'inizio (4 gennaio 2027), formato della tela
automazione/prepara.mjs   genera le tele
automazione/programma.mjs programma i post su Buffer
automazione/stato.json    calendario: cosa è già stato programmato (scritto dall'Action)
automazione/tele.json     impronte delle tele generate (scritto dall'Action)
tele/                     immagini dei post (indirizzi pubblici usati da Buffer)
entropic-book/            immagini della campagna The Entropic Book (programmata a mano)
```

## Segreti

`BUFFER_API_KEY`: chiave API di Buffer (Settings → Secrets and variables → Actions).

## A mano

Actions → Post Instagram → Run workflow. Con «Prova» spuntato mostra solo cosa verrebbe programmato.
