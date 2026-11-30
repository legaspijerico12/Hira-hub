
// get registration form
const registerForm = document.getElementById("registerForm");

registerForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    // get input values
    const fullName = document.getElementById("fullName").value;
    const email = document.getElementById("studentEmail").value;
    const password = document.getElementById("studentPass").value;
    const confirmPassword = document.getElementById("confirmPass").value;
    const message = document.getElementById("registerMessage");

    // check passwords
    if (password !== confirmPassword) {
        message.textContent = "Passwords do not match.";
        return;
    }

    // create student account
    const { data, error } = await window.hiraSupabase.auth.signUp({
        email: email,
        password: password,
        options: {
            data: {
                full_name: fullName
            }
        }
    });

    // show result
    if (error) {
        message.textContent = error.message;
    } else {
        message.textContent = "Registration successful! You can now sign in to your account.";
        registerForm.reset();
    }
});
