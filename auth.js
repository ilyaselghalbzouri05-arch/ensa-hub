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
