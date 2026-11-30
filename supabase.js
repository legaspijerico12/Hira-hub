
// connect to supabase

const supabaseUrl = "https://rpyhxdebdrlponfwqkpc.supabase.co";
const supabaseKey = "sb_publishable_L-591pWfiIhoMRJo2jHppg_2a-GF1y6";

window.hiraSupabase = window.supabase.createClient(
    supabaseUrl,
    supabaseKey
);

console.log("Hira Hub connected to Supabase!");