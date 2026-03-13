const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, AttachmentBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));
require('dotenv').config();

// ============================================================
// CONFIG
// ============================================================
const TOKEN     = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

// ============================================================
// COMMANDES SLASH
// ============================================================
const commands = [
  new SlashCommandBuilder()
    .setName('gfx')
    .setDescription('🎨 Génère un GFX de ton avatar Roblox')
    .addStringOption(o => o.setName('username').setDescription('Ton username Roblox').setRequired(true))
    .addStringOption(o => o.setName('style').setDescription('Style du GFX').setRequired(true)
      .addChoices(
        { name: '🔥 GFX Classique',       value: 'gfx' },
        { name: '🗿 Figurine 3D',          value: 'figurine' },
        { name: '🎨 Art / Illustration',   value: 'art' },
        { name: '👤 Humain Réaliste',      value: 'human' },
        { name: '🌸 Anime / Manga',        value: 'anime' },
      ))
    .addStringOption(o => o.setName('prompt').setDescription('Description optionnelle (ex: dans une forêt la nuit)').setRequired(false)),

  new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('🖼️ Affiche l\'avatar Roblox d\'un joueur')
    .addStringOption(o => o.setName('username').setDescription('Username Roblox').setRequired(true)),

  new SlashCommandBuilder()
    .setName('aide')
    .setDescription('📖 Affiche toutes les commandes'),
];

// ============================================================
// ROBLOX API — récupérer userId + avatar
// ============================================================
async function getRobloxUserId(username) {
  const res = await fetch('https://users.roblox.com/v1/usernames/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  const data = await res.json();
  if (!data.data || data.data.length === 0) throw new Error(`Utilisateur "${username}" introuvable`);
  return { id: data.data[0].id, name: data.data[0].name };
}

async function getRobloxAvatarUrl(userId) {
  const res = await fetch(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${userId}&size=420x420&format=Png&isCircular=false`);
  const data = await res.json();
  if (!data.data || data.data.length === 0) throw new Error('Avatar introuvable');
  return data.data[0].imageUrl;
}

async function getRobloxAvatarBuffer(avatarUrl) {
  const res = await fetch(avatarUrl);
  const buf = await res.arrayBuffer();
  return Buffer.from(buf);
}

// ============================================================
// ENREGISTREMENT COMMANDES
// ============================================================
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  console.log('📡 Enregistrement des commandes...');
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands.map(c => c.toJSON()) });
  console.log('✅ Commandes enregistrées !');
}

// ============================================================
// CLIENT DISCORD
// ============================================================
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', () => {
  console.log(`\n🤖 Bot connecté : ${client.user.tag}`);
  console.log(`📊 Présent sur ${client.guilds.cache.size} serveur(s)`);
  client.user.setActivity('🎨 /gfx | /avatar', { type: 0 });
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  await interaction.deferReply();
  const cmd = interaction.commandName;

  // ── /aide ──────────────────────────────────────────────────
  if (cmd === 'aide') {
    return interaction.editReply({
      embeds: [new EmbedBuilder()
        .setColor(0x7289DA)
        .setTitle('🎨 RobloxGFX Bot — Commandes')
        .setDescription('Transforme ton avatar Roblox en GFX épique !')
        .addFields(
          { name: '🎨 /gfx [username] [style]', value: 'Génère un GFX de ton avatar Roblox\nStyles: GFX, Figurine 3D, Art, Humain Réaliste, Anime' },
          { name: '🖼️ /avatar [username]', value: 'Affiche l\'avatar d\'un joueur Roblox' },
          { name: '🌐 Site web', value: '[gfxroblox.pages.dev](https://gfxroblox.pages.dev)' },
        )
        .setFooter({ text: 'Powered by gfxroblox.pages.dev • RealBlue Community' })
      ],
    });
  }

  // ── /avatar ────────────────────────────────────────────────
  if (cmd === 'avatar') {
    const username = interaction.options.getString('username');
    try {
      const { id, name } = await getRobloxUserId(username);
      const avatarUrl = await getRobloxAvatarUrl(id);
      const buffer = await getRobloxAvatarBuffer(avatarUrl);
      const attachment = new AttachmentBuilder(buffer, { name: 'avatar.png' });

      const embed = new EmbedBuilder()
        .setColor(0x00B2FF)
        .setTitle(`🖼️ Avatar — ${name}`)
        .addFields(
          { name: '🆔 User ID', value: `\`${id}\``, inline: true },
          { name: '🔗 Profil', value: `[Voir sur Roblox](https://www.roblox.com/users/${id}/profile)`, inline: true },
        )
        .setImage('attachment://avatar.png')
        .setFooter({ text: 'RobloxGFX Bot • RealBlue Community' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed], files: [attachment] });
    } catch (err) {
      return interaction.editReply({ content: `❌ ${err.message}` });
    }
  }

  // ── /gfx ───────────────────────────────────────────────────
  if (cmd === 'gfx') {
    const username = interaction.options.getString('username');
    const style    = interaction.options.getString('style');
    const prompt   = interaction.options.getString('prompt') || '';

    const styleLabels = {
      gfx:      '🔥 GFX Classique',
      figurine: '🗿 Figurine 3D',
      art:      '🎨 Art / Illustration',
      human:    '👤 Humain Réaliste',
      anime:    '🌸 Anime / Manga',
    };

    try {
      // 1. Récupérer les infos Roblox
      await interaction.editReply({ content: `⏳ Récupération de l'avatar de **${username}**...` });
      const { id, name } = await getRobloxUserId(username);
      const avatarUrl = await getRobloxAvatarUrl(id);
      const buffer = await getRobloxAvatarBuffer(avatarUrl);
      const attachment = new AttachmentBuilder(buffer, { name: 'avatar.png' });

      // 2. Construire le lien direct vers gfxroblox.pages.dev
      // Le site prend le username en paramètre
      const siteUrl = `https://gfxroblox.pages.dev`;

      // 3. Embed avec l'avatar + instructions
      const embed = new EmbedBuilder()
        .setColor(0xFF6B35)
        .setTitle(`🎨 GFX — ${name}`)
        .setDescription(`Voici l'avatar de **${name}** ! Pour générer ton GFX en style **${styleLabels[style]}**, clique sur le bouton ci-dessous 👇`)
        .addFields(
          { name: '👤 Username', value: name, inline: true },
          { name: '🎨 Style demandé', value: styleLabels[style], inline: true },
          { name: '📝 Prompt', value: prompt || 'Aucun', inline: true },
          { name: '📋 Instructions', value: `1. Clique **"Générer sur le site"**\n2. Entre le username : \`${name}\`\n3. Choisis le style **${styleLabels[style]}**\n4. Ajoute le prompt : \`${prompt || 'aucun'}\`\n5. Génère et reviens partager le résultat !` },
        )
        .setThumbnail('attachment://avatar.png')
        .setFooter({ text: 'gfxroblox.pages.dev • RealBlue Community' })
        .setTimestamp();

      // 4. Bouton vers le site
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('🎨 Générer sur le site')
          .setStyle(ButtonStyle.Link)
          .setURL(siteUrl),
        new ButtonBuilder()
          .setLabel('🖼️ Voir le profil Roblox')
          .setStyle(ButtonStyle.Link)
          .setURL(`https://www.roblox.com/users/${id}/profile`),
      );

      return interaction.editReply({
        content: '',
        embeds: [embed],
        files: [attachment],
        components: [row],
      });

    } catch (err) {
      console.error('❌ GFX error:', err.message);
      return interaction.editReply({ content: `❌ ${err.message}` });
    }
  }
});

// ============================================================
// DÉMARRAGE
// ============================================================
(async () => {
  await registerCommands();
  await client.login(TOKEN);
})();