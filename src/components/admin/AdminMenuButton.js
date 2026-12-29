import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../theme/theme';
import { useAdmin } from '../../context/AdminContext';

/** Opens the side menu; just holds its place when the menu is always visible. */
export default function AdminMenuButton() {
    const openMenu = useAdmin()?.openMenu;
    if (!openMenu) return <View style={styles.space} />;
    return (
        <TouchableOpacity onPress={openMenu} style={styles.button} accessibilityLabel="افتح القائمة">
            <Ionicons name="menu-outline" size={24} color={COLORS.text} />
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    space: { width: 40, height: 40 },
    button: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
        ...SHADOWS.small,
    },
});
