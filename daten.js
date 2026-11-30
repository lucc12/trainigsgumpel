/* Vorlage aus dem Excel-Trainingsplan vom Kumpel (Blätter „Übungen“ und „Trainingsplan“, Stand 30.11.2026).
   Wird nur beim allerersten Start und bei „Plan auf Vorlage zurücksetzen“ verwendet.
   Spalten: Übung, Muskelgruppe, Equipment, Standard-Sätze, Standard-Wdh. */
window.TG_VORLAGE = {
  quelle: 'Excel-Trainingsplan vom Kumpel',
  /* Spotify: clientId aus dem Spotify-Developer-Dashboard (öffentlich, kein Geheimnis; PKCE ohne Client-Secret).
     playlist: Gym-Playlist, die der Knopf öffnet (in den Einstellungen änderbar). */
  spotify: {
    clientId: '',
    playlist: 'https://open.spotify.com/playlist/0tAbNYrGvkuRznnP7va6g3',
    playlistName: 'Gym Krafttraining Deutschrap Hip Hop'
  },
  uebungen: [
    ['Kniebeuge', 'Beine', 'Langhantel', 3, '5-8'],
    ['Bankdrücken', 'Brust', 'Langhantel', 3, '5-8'],
    ['Kreuzheben', 'Rücken / Beine', 'Langhantel', 3, '5-8'],
    ['Schulterdrücken', 'Schulter', 'Langhantel', 3, '8-12'],
    ['Langhantelrudern', 'Rücken', 'Langhantel', 3, '8-12'],
    ['Schrägbankdrücken', 'Brust', 'Kurzhantel', 3, '5-8'],
    ['Klimmzüge', 'Rücken', 'Körpergewicht', 3, '8-12'],
    ['Latzug', 'Rücken', 'Kabel', 3, '8-12'],
    ['Rumänisches Kreuzheben', 'Beinbeuger', 'Langhantel', 3, '8-12'],
    ['Beinpresse', 'Beine', 'Maschine', 3, '5-8'],
    ['Dips', 'Brust / Trizeps', 'Körpergewicht', 3, '8-12'],
    ['Hip Thrust', 'Gesäß', 'Langhantel', 3, '8-12'],
    ['Ausfallschritte', 'Beine', 'Kurzhantel', 3, '8-12'],
    ['Beincurls', 'Beinbeuger', 'Maschine', 3, '15-20'],
    ['Wadenheben', 'Waden', 'Maschine', 3, '15-20'],
    ['Seitheben', 'Schulter', 'Kurzhantel', 3, '15-20'],
    ['Face Pulls', 'hintere Schulter', 'Kabel', 3, '15-20'],
    ['Bizepscurls', 'Bizeps', 'Kurzhantel', 3, '15-20'],
    ['Trizepsdrücken', 'Trizeps', 'Kabel', 3, '15-20'],
    ['Plank', 'Rumpf', 'Körpergewicht', 3, '30-60 s'],
    ['Lockeres Cardio', 'Ausdauer', 'beliebig', 1, '20-30 min'],
    ['Liegestütz', 'Brust', 'Körpergewicht', 3, '20-30'],
    ['Superman', 'Rücken', 'Körpergewicht', 3, '20-30'],
    ['Sit Ups', 'Bauch', 'Körpergewicht', 3, '20-30'],
    ['Crunches', 'Bauch', 'Körpergewicht', 3, '20-30'],
    ['Brustpresse', 'Brust', 'Maschine', 3, '8-12'],
    ['Butterfly', 'Brust', 'Maschine', 3, '8-12'],
    ['Breites Rudern', 'Rücken', 'Maschine', 3, '8-12'],
    ['Enges Rudern', 'Rücken', 'Maschine', 3, '8-12'],
    ['Beinstrecker', 'Beine', 'Maschine', 3, '15-20'],
    ['Adduktoren', 'Beine', 'Maschine', 3, '15-20'],
    ['Cable Crunches', 'Bauch', 'Kabel', 3, '15-20']
  ],
  /* Montag bis Sonntag, Reihenfolge wie im Blatt „Trainingsplan“ */
  plan: [
    { fokus: 'Oberkörper', uebungen: ['Seitheben', 'Brustpresse', 'Latzug', 'Butterfly', 'Breites Rudern', 'Trizepsdrücken', 'Bizepscurls', 'Lockeres Cardio'] },
    { fokus: 'Unterkörper', uebungen: ['Beincurls', 'Beinpresse', 'Beinstrecker', 'Wadenheben', 'Adduktoren', 'Cable Crunches', 'Lockeres Cardio'] },
    { fokus: 'Ruhetag', uebungen: [] },
    { fokus: 'Ruhetag', uebungen: [] },
    { fokus: 'Ganzkörper', uebungen: ['Beincurls', 'Beinpresse', 'Seitheben', 'Schrägbankdrücken', 'Latzug', 'Trizepsdrücken', 'Bizepscurls', 'Plank', 'Lockeres Cardio'] },
    { fokus: 'Ruhetag', uebungen: [] },
    { fokus: 'Ruhetag', uebungen: [] }
  ]
};
