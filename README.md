# Tombola Live

Segnapremi per sei persone, con cartelle da 1 € e cartellone da 6 €. Permette di dividere i premi, conservare più partite e calcolare chi paga chi a fine serata. I saldi includono le quote della partita in corso.

## Giocare

1. Inserisci i nomi, imposta le cartelle e scegli il cartellone.
2. Avvia la partita e scegli **Condividi in diretta**. Puoi inviare il link spettatori oppure mostrare il QR.
3. Tocca un premio, scegli uno o più nomi e conferma. Per una correzione, riapri il premio.
4. Salva la partita nello storico. **Nuova serata** azzera i saldi e archivia le partite concluse. **Azzera partita** rimuove i premi della sola partita in corso.

Il quinto posto è quello evidenziato nella vista di gestione. I permessi dipendono dal link privato verificato dal server. Conserva quel link separatamente. Chi lo possiede può modificare i risultati. Il QR apre la diretta in lettura. I giocatori vedono i saldi degli altri partecipanti.

I tavoli condivisi scadono dopo sette giorni di inattività. Interrompere la diretta rimuove la copia condivisa, incluso lo storico. Il browser del gestore conserva una copia locale finché non vengono cancellati i dati del sito.

## Sviluppo

Occorrono Node.js 24 e npm. La modalità locale funziona anche senza servizio di sincronizzazione.

```sh
npm ci
npm test
npm run build
npm start
```

Apri http://127.0.0.1:3000. Per la diretta, imposta `LIVE_ORIGIN` in `.env.local` prima di avviare il server. Usa l'origine HTTPS di un backend fidato, senza percorso né credenziali.

## Pubblicazione su Vercel

Importa il repository dalla radice con il preset Other. La configurazione in `vercel.json` genera il sito statico in `public`. La funzione `api/live.js` inoltra le richieste al backend indicato dalla variabile server `LIVE_ORIGIN`. Il browser usa soltanto il percorso relativo `/api/live`.

Per mantenere i tavoli esistenti, configura lo stesso backend sulla nuova installazione. Sostituisci il dominio dei link di gioco mantenendo il frammento che inizia con il cancelletto. Al primo accesso dal nuovo dominio, il gestore deve riaprire il proprio link privato. Non inserire mai i link dei tavoli nel codice o nelle issue.

## Backend separato

La cartella `backend` contiene la funzione per Cloudflare Workers e lo schema SQL. Per una nuova installazione crea un database D1, applica una sola volta `backend/schema.sql`, associa il database al binding `DB` del Worker e pubblica `backend/index.ts` come punto di ingresso. Imposta il suo indirizzo HTTPS come `LIVE_ORIGIN` su Vercel. Un database nuovo sarà vuoto.

Il progetto non contiene database, link di gestione o dati dei partecipanti. Il QR viene generato localmente tramite la dipendenza qrcode-generator.
