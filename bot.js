const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, AttachmentBuilder, EmbedBuilder } = require('discord.js');
const { createCanvas, loadImage } = require('canvas');
require('dotenv').config();

const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

// ============================================================
// CONFIG
// ============================================================
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const HF_API_KEY = process.env.HF_API_KEY;

const commands = [
  new SlashCommandBuilder()
    .setName('gfx')
    .setDescription('🎨 Génère un GFX de ton avatar Roblox')
    .addStringOption(o => o.setName('username').setDescription('Ton username Roblox').setRequired(true))
    .addStringOption(o => o.setName('style').setDescription('Style du GFX').setRequired(true)
      .addChoices(
        { name: '🔥 GFX Classique', value: 'gfx' },
        { name: '🗿 Figurine 3D', value: 'figurine' },
        { name: '🎨 Art / Illustration', value: 'art' },
        { name: '👤 Humain Réaliste', value: 'human' },
        { name: '🌸 Anime / Manga', value: 'anime' },
      ))
    .addStringOption(o => o.setName('prompt').setDescription('Thème (ex: dans l\'espace, médiéval...)').setRequired(false)),
  new SlashCommandBuilder()
    .setName('aide')
    .setDescription('📖 Affiche l\'aide')
];

// ============================================================
// FONCTIONS UTILES
// ============================================================

async function getRobloxAvatar(username) {
  const res = await fetch('https://users.roblox.com/v1/usernames/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  const data = await res.json();
  if (!data.data?.[0]) throw new Error(`Utilisateur "${username}" introuvable`);
  
  const userId = data.data[0].id;
  const thumbRes = await fetch(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${userId}&size=420x420&format=Png&isCircular=false`);
  const thumbData = await thumbRes.json();
  return { url: thumbData.data[0].imageUrl, name: data.data[0].name };
}

// ============================================================
// LOGIQUE DE GÉNÉRATION (Canvas + Timer)
// ============================================================

async function generateGFX(avatarUrl, username, style, userTheme) {
  const startTime = Date.now(); // Lancement du chrono
  
  const canvas = createCanvas(900, 900);
  const ctx = canvas.getContext('2d');

  // Simulation de l'influence de l'IA sur le thème (ici via Canvas pour l'exemple)
  const styles = {
    gfx: ['#ff00cc', '#3333ff', 'Epic Roblox cinematic GFX'],
    figurine: ['#f7971e', '#ffd200', '3D Roblox collectible toy'],
    art: ['#00c6ff', '#0072ff', 'Digital Roblox painting'],
    human: ['#232526', '#414345', 'Realistic Roblox human hybrid'],
    anime: ['#ff9966', '#ff5e62', 'Roblox character in Anime style']
  };

  const [c1, c2, aiDescription] = styles[style] || styles.gfx;

  // Background
  const gradient = ctx.createLinearGradient(0, 0, 900, 900);
  gradient.addColorStop(0, c1);
  gradient.addColorStop(1, c2);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 900, 900);

  // Avatar
  const avatar = await loadImage(avatarUrl);
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 50;
  ctx.drawImage(avatar, 200, 150, 500, 500);

  // Texte
  ctx.shadowBlur = 0;
  ctx.fillStyle = "white";
  ctx.font = "bold 50px Arial";
  ctx.textAlign = "center";
  ctx.fillText(username.toUpperCase(), 450, 750);
  
  if (userTheme) {
    ctx.font = "italic 30px Arial";
    ctx.fillText(`Thème: ${userTheme}`, 450, 800);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2); // Calcul du temps
  return { buffer: canvas.toBuffer(), duration, aiDescription };
}

// ============================================================
// BOT EVENTS
// ============================================================

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'gfx') {
    await interaction.deferReply();
    
    const username = interaction.options.getString('username');
    const style = interaction.options.getString('style');
    const theme = interaction.options.getString('prompt') || 'Standard';

    try {
      const roblox = await getRobloxAvatar(username);
      const { buffer, duration, aiDescription } = await generateGFX(roblox.url, roblox.name, style, theme);
      
      const attachment = new AttachmentBuilder(buffer, { name: 'gfx.png' });
      const embed = new EmbedBuilder()
        .setTitle(`🎨 GFX de ${roblox.name}`)
        .setDescription(`**Style:** ${style}\n**Thème IA:** ${aiDescription} ${theme}`)
        .addFields({ name: '⏱️ Temps de génération', value: `\`${duration} secondes\``, inline: true })
        .setImage('attachment://gfx.png')
        .setColor('#00ff99')
        .setFooter({ text: 'Roblox GFX AI System' });

      await interaction.editReply({ embeds: [embed], files: [attachment] });
    } catch (e) {
      await interaction.editReply(`❌ Erreur : ${e.message}`);
    }
  }
});

// Enregistrement des commandes
const rest = new REST({ version: '10' }).setToken(TOKEN);
(async () => {
  try {
    console.log('🔄 Chargement des commandes...');
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands.map(c => c.toJSON()) });
    console.log('✅ Bot Prêt !');
    client.login(TOKEN);
  } catch (error) {
    console.error(error);
  }
})();
