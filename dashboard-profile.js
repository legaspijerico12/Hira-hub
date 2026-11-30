(function() {
    const avatar = document.getElementById("studentAvatar");
    const greeting = document.getElementById("studentGreeting");
    const nameElement = document.getElementById("studentName");
    const yearSectionElement = document.getElementById("studentYearSection");

    if (!avatar || !greeting || !nameElement || !yearSectionElement) {
        console.error("Dashboard profile elements are missing.");
        return;
    }

    function cleanText(value) {
        return typeof value === "string" ? value.trim() : "";
    }

    function initialsFromName(name) {
        const parts = cleanText(name).split(/\s+/).filter(Boolean);
        if (parts.length === 0) {
            return "S";
        }

        if (parts.length === 1) {
            return parts[0].charAt(0).toUpperCase();
        }

        return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    function renderProfile(user, profile) {
        const metadata = user && user.user_metadata ? user.user_metadata : {};
        const profileName = profile ? cleanText(profile.full_name) : "";
        const metadataName = cleanText(metadata.full_name);
        const fullName = profileName || metadataName;
        const isAuthenticated = Boolean(user);
        const displayName = fullName || (isAuthenticated ? "Student" : "Guest");
        const firstName = displayName.split(/\s+/)[0];
        const yearSection = (profile ? cleanText(profile.year_section) : "")
            || cleanText(metadata.year_section);

        avatar.textContent = initialsFromName(displayName);
        nameElement.textContent = displayName;
        greeting.textContent = isAuthenticated
            ? "Welcome back, " + firstName + "!"
            : "Welcome to HiraHub!";
        yearSectionElement.textContent = yearSection ? "Year & Section: " + yearSection : "";
        yearSectionElement.hidden = !yearSection;
    }

    async function fetchProfile(userId) {
        const profiles = window.hiraSupabase.from("profiles");
        let result = await profiles
            .select("full_name, year_section")
            .eq("id", userId)
            .maybeSingle();

        const missingYearSection = result.error
            && (
                result.error.code === "42703"
                || (
                    result.error.code === "PGRST204"
                    && /year_section/i.test(result.error.message || "")
                )
            );
        if (missingYearSection) {
            result = await window.hiraSupabase
                .from("profiles")
                .select("full_name")
                .eq("id", userId)
                .maybeSingle();
        }

        if (result.error) {
            console.error("Unable to load the student profile:", result.error);
            return null;
        }

        return result.data;
    }

    async function initializeProfile() {
        if (!window.hiraSupabase || !window.hiraSupabase.auth) {
            console.error("Supabase authentication is unavailable; showing the guest profile.");
            renderProfile(null, null);
            return;
        }

        try {
            const sessionResult = await window.hiraSupabase.auth.getSession();
            if (sessionResult.error) {
                console.error("Unable to restore the student session:", sessionResult.error);
                renderProfile(null, null);
                return;
            }

            const session = sessionResult.data ? sessionResult.data.session : null;
            const user = session ? session.user : null;
            if (!user) {
                renderProfile(null, null);
                return;
            }

            let profile = null;
            try {
                profile = await fetchProfile(user.id);
            } catch (error) {
                console.error("Unable to load the student profile:", error);
            }
            renderProfile(user, profile);
        } catch (error) {
            console.error("Unable to load the dashboard profile:", error);
            renderProfile(null, null);
        }
    }

    initializeProfile();
})();
