import React, { useState } from 'react';
import { Alert, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AdminMenuButton from '../../components/admin/AdminMenuButton';
import { COLORS, FONTS, SIZES } from '../../theme/theme';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

export default function AdminBroadcastScreen() {
    const { token } = useAuth();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);

    const send = async () => {
        if (!title.trim() || !body.trim()) {
            Alert.alert('تنبيه', 'يرجى إدخال العنوان والمحتوى');
            return;
        }
        setSending(true);
        try {
            const result = await api.broadcastNotification(title.trim(), body.trim(), token);
            setTitle('');
            setBody('');
            Alert.alert('تم ✅', `تم إرسال الإشعار لـ ${result.sent} مستخدم`);
        } catch (error) {
            Alert.alert('خطأ', error.message);
        } finally {
            setSending(false);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />
            <View style={styles.header}>
                <AdminMenuButton />
                <Text style={styles.title}>إشعار جماعي</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <TextInput
                    style={styles.input}
                    placeholder="عنوان الإشعار"
                    placeholderTextColor={COLORS.textMuted}
                    value={title}
                    onChangeText={setTitle}
                    textAlign="right"
                />
                <TextInput
                    style={[styles.input, styles.body]}
                    placeholder="محتوى الإشعار"
                    placeholderTextColor={COLORS.textMuted}
                    value={body}
                    onChangeText={setBody}
                    multiline
                    textAlign="right"
                />
                <TouchableOpacity
                    style={[styles.sendBtn, sending && { opacity: 0.7 }]}
                    onPress={send}
                    disabled={sending}
                >
                    <Ionicons name="send-outline" size={18} color={COLORS.white} />
                    <Text style={styles.sendBtnText}>{sending ? 'جاري الإرسال...' : 'إرسال للجميع'}</Text>
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: SIZES.spacing_xl,
        paddingTop: 60,
        paddingBottom: SIZES.spacing_base,
        justifyContent: 'space-between',
    },
    title: { color: COLORS.text, fontSize: SIZES.xl, ...FONTS.bold },
    content: { padding: SIZES.spacing_xl, gap: 12 },
    input: {
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: SIZES.radius_lg,
        paddingHorizontal: 16,
        paddingVertical: 12,
        color: COLORS.text,
        fontSize: SIZES.md,
        ...FONTS.regular,
    },
    body: { height: 120, textAlignVertical: 'top' },
    sendBtn: {
        backgroundColor: COLORS.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: SIZES.radius_xl,
        paddingVertical: 14,
        gap: 8,
        marginTop: 4,
    },
    sendBtnText: { color: COLORS.white, fontSize: SIZES.base, ...FONTS.bold },
});
