"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface DeleteButtonProps {
    table: "housing_listings" | "lost_and_found" | "announcements" | "academic_resources";
    id: string | number;
    onDeleted: () => Promise<void> | void;
    confirmMessage?: string;
    label?: string;
}

export function DeleteButton({
    table,
    id,
    onDeleted,
    confirmMessage = "Voulez-vous vraiment supprimer cet élément ?",
    label = "Supprimer",
}: DeleteButtonProps) {
    const [deleting, setDeleting] = useState(false);

    const handleDelete = async () => {
        if (!window.confirm(confirmMessage)) return;
        setDeleting(true);
        try {
            const { error } = await supabase.from(table).delete().eq("id", id);
            if (error) throw error;
            await onDeleted();
        } catch (err: any) {
            alert("Erreur suppression : " + err.message);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium disabled:opacity-50"
            title={label}
        >
            <Trash2 className="w-3.5 h-3.5" />
            {deleting ? "..." : label}
        </button>
    );
}
