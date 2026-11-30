(function() {
    const loginForm = document.getElementById("loginForm");
    if (!loginForm) {
        return;
    }

    const message = document.getElementById("loginMessage");
    const submitButton = loginForm.querySelector('button[type="submit"]');

    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        message.textContent = "";
        submitButton.disabled = true;

        try {
            const result = await window.hiraSupabase.auth.signInWithPassword({
                email: document.getElementById("studentEmail").value.trim(),
                password: document.getElementById("studentPass").value
            });

            if (result.error) {
                message.textContent = result.error.message;
                return;
            }

            window.location.assign("dashboard.html");
        } catch (error) {
            console.error("Unable to sign in with Supabase:", error);
            message.textContent = "Unable to sign in right now. Please try again.";
        } finally {
            submitButton.disabled = false;
        }
    });
})();
