# luanabagnasco/social

Post Instagram automatici dalle serie pubblicate su [luanabagnasco.ch](https://luanabagnasco.ch), via Buffer.

## Come funziona

Ogni domenica la GitHub Action **Post Instagram**:

1. legge le serie pubblicate dalla repo `luanabagnasco/site` (testo social, opere con social sì);
2. prepara per ogni opera l'immagine del post (`tele/<serie>/<opera>.jpg`, 1080 × 1350, 4:5): **l'opera intera appesa a una parete chiara, con un'ombra marcata**. Nessuna stanza e nessuna foto: la parete è disegnata. L'opera occupa l'80% dell'altezza (verticali) o il 92% della larghezza (orizzontali). La stessa immagine vale per i post singoli e per i caroselli;
3. programma su Buffer i post delle **due settimane successive** negli slot liberi: lunedì, mercoledì, venerdì alle 19:00 (ora di Zurigo).

Regole:

- **una settimana, una serie** (deciso il 18 dicembre 2026). Primo giro: le serie nell'ordine della pagina Work; il lunedì il **carosello** della serie, mercoledì e venerdì le sue prime due **opere singole**. Con le 16 serie di oggi il giro va dal 4 gennaio al 23 aprile 2027;
- una serie nuova sul sito prende la settimana successiva (carosello e due opere); le altre slittano di una settimana;
- finiti i caroselli (regola provvisoria, da rivedere ad aprile con gli insights): ogni settimana una serie con tre opere singole non ancora uscite, a rotazione;
- didascalia del carosello: riga del titolo («Serie · Ciclo · Anno»), il testo social della serie, poi tecnica · misure (altezza × larghezza) · edizione, come sul sito;
- didascalia dei post singoli: solo «Opera · Serie · Ciclo · Anno» e tecnica · misure · edizione, senza il testo della serie (deciso il 28 dicembre 2026). I crediti delle immagini di origine restano sul sito;
- uno slot con un post già programmato (anche messo a mano in Buffer) viene lasciato com'è: la serie della settimana usa gli slot liberi;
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
