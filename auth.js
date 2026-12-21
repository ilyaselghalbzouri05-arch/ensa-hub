async function inscription(email, password) {

    // Sécurité bonus : limiter aux emails universitaires
    if (!email.endsWith("@etu.uae.ac.ma")) {
        alert("Inscription réservée aux emails universitaires @etu.uae.ac.ma");
        return;
    }

    const { data, error } = await db.auth.signUp({
        email: email,
        password: password
    });

    if (error) {
        alert("Erreur : " + error.message);
        return;
    }

    // Message important après l'inscription
    alert("✅ Compte créé !\n\nUn email de confirmation t'a été envoyé. " +
          "Vérifie ta boîte de réception (et les spams) puis clique " +
          "sur le lien pour activer ton compte.");
}
async function connexion(email, password) {

    const { data, error } = await db.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {

        // Cas spécifique : email pas encore confirmé
        if (error.message.toLowerCase().includes("not confirmed") ||
            error.message.toLowerCase().includes("email not confirmed")) {
            alert("📧 Ton email n'est pas encore confirmé.\n" +
                  "Vérifie ta boîte de réception et clique sur le lien de confirmation.");
        } else {
            alert("Email ou mot de passe incorrect.");
        }
        return;
    }

    startApp();
}
