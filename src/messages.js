const en = {
  help: `git clone, but nothing in the repo runs by itself.

  safe-to-open <repo> [folder]          clone, keep auto-run files off the disk
  safe-to-open status <folder>          list what is held and what you allowed
  safe-to-open show <folder> <file>     print a held file, invisible characters included
  safe-to-open allow <folder> <file...> write held files to disk
  safe-to-open hold <folder> <file...>  undo allow, take them off the disk again

  <repo> is owner/name, a GitHub link, or anything git clone accepts.

  -b, --branch <name>   clone this branch
      --depth <n>       shallow clone
      --lang <en|tr>    language of this tool's messages
  -v, --version
  -h, --help

  Run it from outside the cloned folder: inside it, npx could pick up
  a fake safe-to-open that the repo ships.`,
  cloned: (d) => `Cloned into ${d}`,
  status: (d) => d,
  none: 'No auto-run files found. Nothing was held.',
  held: (n) => `${n} ${n === 1 ? 'file was' : 'files were'} not written to disk.`,
  wouldRun: 'Could have run by itself:',
  others: 'Also held (editor settings, agent instructions and similar):',
  hidden: (n) => `${n} invisible ${n === 1 ? 'character' : 'characters'}`,
  unreadable: 'could not be read, look at it yourself',
  more: (n) => `and ${n} more`,
  files: (n) => `${n} files`,
  install: 'Not held, runs if you install:',
  installTip: 'To install without them: npm install --ignore-scripts',
  submodules: (n) => `${n} ${n === 1 ? 'submodule was' : 'submodules were'} not downloaded. If you fetch them, they are not protected.`,
  allowedList: 'Allowed by you:',
  changed: 'changed since you allowed it',
  look: 'Look inside:',
  open: 'Allow a file:',
  limit: 'The rest of the code was not checked. This does not mean the repo is safe.',
  opened: (n) => `Written to disk (${n}):`,
  closed: (n) => `Off the disk again (${n}):`,
  leaked: 'These files should have been held but are on disk. Do not open this folder:',
  usage: 'Wrong usage. See: safe-to-open --help',
  when: {
    'agent-start': 'when an AI agent starts',
    'agent-event': 'while an AI agent works',
    mcp: 'MCP server',
    'folder-open': 'when the folder opens',
    'container-host': 'on your machine, before the container',
    container: 'inside the dev container',
    shell: 'direnv, on entering the folder',
  },
};

const tr = {
  help: `git clone gibi, ama repodaki hiçbir şey kendiliğinden çalışmaz.

  safe-to-open <repo> [klasör]             klonla, otomatik çalışan dosyaları diske yazma
  safe-to-open status <klasör>             kapalı tutulanları ve izin verdiklerinizi listele
  safe-to-open show <klasör> <dosya>       kapalı dosyayı görünmez karakterleriyle göster
  safe-to-open allow <klasör> <dosya...>   kapalı dosyaları diske yaz
  safe-to-open hold <klasör> <dosya...>    izni geri al, dosyaları diskten kaldır

  <repo>: sahip/ad, GitHub bağlantısı ya da git clone'un kabul ettiği herhangi bir adres.

  -b, --branch <ad>     bu dalı klonla
      --depth <n>       geçmişin yalnızca son n commit'ini indir
      --lang <en|tr>    mesajların dili
  -v, --version
  -h, --help

  Komutu klonlanan klasörün dışından çalıştırın: içinde npx, reponun
  getirdiği sahte bir safe-to-open'ı başlatabilir.`,
  cloned: (d) => `Klonlandı: ${d}`,
  status: (d) => d,
  none: 'Otomatik çalışan dosya bulunmadı, kapalı tutulan bir şey yok.',
  held: (n) => `${n} dosya diske yazılmadı.`,
  wouldRun: 'Kendiliğinden çalışabilirdi:',
  others: 'Bunlar da kapalı (editör ayarları, asistan talimatları ve benzerleri):',
  hidden: (n) => `${n} görünmez karakter`,
  unreadable: 'okunamadı, kendiniz bakın',
  more: (n) => `ve ${n} tane daha`,
  files: (n) => `${n} dosya`,
  install: 'Kapalı değil, kurulum yaparsanız çalışır:',
  installTip: 'Bunlar olmadan kurmak için: npm install --ignore-scripts',
  submodules: (n) => `${n} submodule indirilmedi. Sonradan indirirseniz korunmaz.`,
  allowedList: 'İzin verdikleriniz:',
  changed: 'izin verdiğinizden beri değişti',
  look: 'İçine bakmak için:',
  open: 'Bir dosyayı açmak için:',
  limit: 'Kodun geri kalanı incelenmedi. Bu, reponun güvenli olduğu anlamına gelmez.',
  opened: (n) => `Diske yazıldı (${n}):`,
  closed: (n) => `Yeniden kapatıldı (${n}):`,
  leaked: 'Bu dosyalar kapalı tutulmalıydı ama diskte. Bu klasörü açmayın:',
  usage: 'Hatalı kullanım. Bkz: safe-to-open --help',
  when: {
    'agent-start': 'AI asistanı başlayınca',
    'agent-event': 'AI asistanı çalışırken',
    mcp: 'MCP sunucusu',
    'folder-open': 'klasör açılınca',
    'container-host': 'bilgisayarınızda, kapsayıcıdan önce',
    container: 'dev container içinde',
    shell: 'direnv, klasöre girince',
  },
};

export function messages(lang) {
  const locale = lang ?? process.env.LC_ALL ?? process.env.LANG ?? Intl.DateTimeFormat().resolvedOptions().locale;
  return /^tr\b|^tr_/i.test(locale) ? tr : en;
}
