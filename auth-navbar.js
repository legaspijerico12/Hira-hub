(function() {
    const signInLink = document.querySelector(".auth-sign-in");
    const signUpLink = document.querySelector(".auth-sign-up");
    const dashboardNavItem = document.querySelector(".auth-dashboard-item");
    const signOutButton = document.querySelector(".auth-sign-out");
    const statusMessage = document.querySelector(".auth-status");

    if (!signInLink || !signUpLink || !dashboardNavItem || !signOutButton) {
        console.error("Authentication navbar controls are missing from this page.");
        return;
    }

    function showAuthError(message) {
        if (statusMessage) {
            statusMessage.textContent = message;
            statusMessage.hidden = false;
        }
    }

    if (!window.hiraSupabase || !window.hiraSupabase.auth) {
        console.error("Supabase authentication is unavailable; showing guest navigation.");
        signInLink.hidden = false;
        signUpLink.hidden = false;
        dashboardNavItem.hidden = true;
        signOutButton.hidden = true;
        showAuthError("Sign-in services are temporarily unavailable.");
        return;
    }

    const auth = window.hiraSupabase.auth;
    if (
        typeof auth.getSession !== "function"
        || typeof auth.onAuthStateChange !== "function"
        || typeof auth.signOut !== "function"
    ) {
        console.error("Supabase authentication methods are unavailable; showing guest navigation.");
        showAuthError("Sign-in services are temporarily unavailable.");
        return;
    }

    let authEventVersion = 0;

    function updateNavbar(session) {
        const signedIn = Boolean(session);
        signInLink.hidden = signedIn;
        signUpLink.hidden = signedIn;
        dashboardNavItem.hidden = !signedIn;
        signOutButton.hidden = !signedIn;
        if (statusMessage) {
            statusMessage.textContent = "";
            statusMessage.hidden = true;
        }
    }

    try {
        window.hiraSupabase.auth.onAuthStateChange(function(_event, session) {
            authEventVersion += 1;
            updateNavbar(session);
        });
    } catch (error) {
        console.error("Unable to subscribe to Supabase authentication changes:", error);
        updateNavbar(null);
        showAuthError("Unable to check your sign-in status. Please refresh the page.");
        return;
    }

    const initialAuthEventVersion = authEventVersion;
    window.hiraSupabase.auth.getSession().then(function(result) {
        if (result.error) {
            console.error("Unable to restore the Supabase session:", result.error);
            if (authEventVersion === initialAuthEventVersion) {
                updateNavbar(null);
                showAuthError("Unable to check your sign-in status. Please refresh the page.");
            }
            return;
        }

        if (authEventVersion === initialAuthEventVersion) {
            updateNavbar(result.data.session);
        }
    }).catch(function(error) {
        console.error("Unable to restore the Supabase session:", error);
        if (authEventVersion === initialAuthEventVersion) {
            updateNavbar(null);
            showAuthError("Unable to check your sign-in status. Please refresh the page.");
        }
    });

    signOutButton.addEventListener("click", async function() {
        signOutButton.disabled = true;
        if (statusMessage) {
            statusMessage.hidden = true;
            statusMessage.textContent = "";
        }

        try {
            const result = await window.hiraSupabase.auth.signOut();
            if (result.error) {
                throw result.error;
            }
            window.location.assign("index.html");
        } catch (error) {
            console.error("Unable to sign out from Supabase:", error);
            signOutButton.disabled = false;
            showAuthError("Unable to sign out. Please try again.");
        }
    });
})();
