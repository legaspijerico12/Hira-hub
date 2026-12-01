(function() {
    const themeToggle = document.getElementById("themeToggle");
    const darkModeEnabled = localStorage.getItem("hiraHubDarkMode") === "true";

    document.body.classList.toggle("dark-mode", darkModeEnabled);

    if (!themeToggle) {
        return;
    }

    themeToggle.checked = darkModeEnabled;
    themeToggle.addEventListener("change", function() {
        document.body.classList.toggle("dark-mode", themeToggle.checked);
        localStorage.setItem("hiraHubDarkMode", themeToggle.checked);
    });
})();
