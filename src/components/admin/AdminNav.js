import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES } from '../../theme/theme';
import { useAuth } from '../../context/AuthContext';

export const ADMIN_HOME = 'AdminDashboard';

/** `badge` names the counter in the admin stats shown next to the entry. */
const SECTIONS = [
    {
        items: [{ title: 'لوحة الإدارة', icon: 'home-outline', screen: ADMIN_HOME }],
    },
    {
        title: 'إدارة العمليات',
        items: [
            { title: 'إدارة الطلبات', icon: 'list', screen: 'AdminOrders', badge: 'pendingOrders' },
            { title: 'شكاوي واقتراحات', icon: 'chatbubbles-outline', screen: 'AdminSuggestions' },
            { title: 'طلبات الـ VIP', icon: 'star-outline', screen: 'AdminVipRequests', badge: 'pendingVipRequests' },
            { title: 'العملاء الأكثر نشاطاً', icon: 'people-outline', screen: 'AdminActiveUsers' },
            { title: 'إدارة العملاء', icon: 'people-circle-outline', screen: 'AdminUsers' },
            { title: 'إحصائيات الأيام', icon: 'bar-chart-outline', screen: 'AdminOrderStats' },
        ],
    },
    {
        title: 'إدارة المحتوى',
        items: [
            { title: 'إدارة القائمة', icon: 'restaurant', screen: 'AdminMenu', children: ['AdminMenuForm'] },
            { title: 'إدارة الأقسام', icon: 'folder-open-outline', screen: 'AdminCategories' },
            { title: 'إدارة القصص', icon: 'images-outline', screen: 'AdminStories', children: ['AdminStoryForm'] },
        ],
    },
    {
        title: 'الإعدادات والخصومات',
        items: [
            { title: 'إدارة الكوبونات', icon: 'ticket-outline', screen: 'AdminCoupons' },
            { title: 'مناطق التوصيل', icon: 'map-outline', screen: 'AdminDeliveryZones' },
        ],
    },
    {
        title: 'التسويق',
        items: [{ title: 'إشعار جماعي', icon: 'megaphone-outline', screen: 'AdminBroadcast' }],
    },
];

/** The admin menu itself. `onClose` is passed only by the phone drawer. */
export default function AdminNav({ current, stats, onSelect, onClose }) {
    const { logout } = useAuth();

    const handleLogout = () => {
        Alert.alert('تسجيل الخروج', 'هل أنت متأكد أنك تريد تسجيل الخروج؟', [
            { text: 'إلغاء', style: 'cancel' },
            { text: 'خروج', style: 'destructive', onPress: logout },
        ]);
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.brand}>بيتزا عزيز</Text>
                {onClose && (
                    <TouchableOpacity onPress={onClose} style={styles.close} accessibilityLabel="إغلاق القائمة">
                        <Ionicons name="close" size={24} color={COLORS.textMuted} />
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                {SECTIONS.map((section) => (
                    <View key={section.title || ADMIN_HOME} style={styles.section}>
                        {!!section.title && <Text style={styles.sectionTitle}>{section.title}</Text>}
                        {section.items.map((item) => {
                            const active = current === item.screen || !!item.children?.includes(current);
                            const count = (item.badge && stats?.[item.badge]) || 0;
                            return (
                                <TouchableOpacity
                                    key={item.screen}
                                    activeOpacity={0.7}
                                    onPress={() => (current === item.screen ? onClose?.() : onSelect(item.screen))}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                    style={[styles.item, active && styles.itemActive]}
                                >
                                    <Ionicons name={item.icon} size={20} color={active ? COLORS.primary : COLORS.text} />
                                    <Text numberOfLines={1} style={[styles.itemText, active && styles.itemTextActive]}>
                                        {item.title}
                                    </Text>
                                    {count > 0 && (
                                        <View style={styles.badge}>
                                            <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                ))}
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity activeOpacity={0.7} onPress={handleLogout} style={styles.item}>
                    <Ionicons name="log-out-outline" size={20} color={COLORS.error} />
                    <Text style={[styles.itemText, { color: COLORS.error }]}>تسجيل الخروج</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 40,
        paddingHorizontal: SIZES.spacing_lg,
        paddingTop: 60,
        paddingBottom: SIZES.spacing_md,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    brand: { color: COLORS.text, fontSize: SIZES.lg, ...FONTS.extraBold },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    list: { flex: 1 },
    listContent: { padding: SIZES.spacing_md },
    section: { marginBottom: SIZES.spacing_base },
    sectionTitle: {
        alignSelf: 'flex-start',
        color: COLORS.textMuted,
        fontSize: SIZES.sm,
        ...FONTS.bold,
        paddingHorizontal: SIZES.spacing_md,
        marginBottom: SIZES.spacing_xs,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: SIZES.spacing_md,
        paddingVertical: 12,
        borderRadius: SIZES.radius_md,
    },
    itemActive: { backgroundColor: 'rgba(232,93,44,0.15)' },
    itemText: { flexShrink: 1, color: COLORS.text, fontSize: SIZES.md, ...FONTS.semiBold },
    itemTextActive: { color: COLORS.primary, ...FONTS.bold },
    badge: {
        marginStart: 'auto',
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        paddingHorizontal: 5,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.primary,
    },
    badgeText: { color: COLORS.white, fontSize: SIZES.xs, ...FONTS.bold },
    footer: {
        padding: SIZES.spacing_md,
        paddingBottom: 28,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
});
