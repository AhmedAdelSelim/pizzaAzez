import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AdminMenuButton from '../../components/admin/AdminMenuButton';
import { COLORS, FONTS, SIZES, SHADOWS } from '../../theme/theme';
import { useAdmin } from '../../context/AdminContext';

export default function AdminDashboardScreen({ navigation }) {
    const { stats, statsLoading: loading, loadStats } = useAdmin();

    useEffect(() => navigation.addListener('focus', () => loadStats()), [navigation, loadStats]);

    const StatCard = ({ title, value, icon, color }) => (
        <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: `${color}10` }]}>
                <Ionicons name={icon} size={24} color={color} />
            </View>
            <View style={styles.statContent}>
                <Text style={styles.statValue}>{value}</Text>
                <Text style={styles.statTitle}>{title}</Text>
            </View>
        </View>
    );

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />
            <View style={styles.header}>
                <AdminMenuButton />
                <Text style={styles.title}>لوحة الإدارة</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView 
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={loading} onRefresh={loadStats} tintColor={COLORS.primary} />}
            >
                {/* Stats Section */}
                <View style={styles.statsContainer}>
                    <View style={styles.statsRow}>
                        <StatCard 
                            title="إجمالي المبيعات" 
                            value={`${stats?.totalRevenue || 0} ج.م`} 
                            icon="cash-outline" 
                            color="#4CAF50" 
                        />
                        <StatCard 
                            title="إجمالي الطلبات" 
                            value={stats?.totalOrders || 0} 
                            icon="cart-outline" 
                            color="#2196F3" 
                        />
                    </View>
                    <View style={styles.statsRow}>
                        <StatCard 
                            title="طلبات قيد التنفيذ" 
                            value={stats?.pendingOrders || 0} 
                            icon="time-outline" 
                            color="#FF9800" 
                        />
                        <StatCard 
                            title="إجمالي العملاء" 
                            value={stats?.totalUsers || 0} 
                            icon="people-outline" 
                            color="#9C27B0" 
                        />
                    </View>
                </View>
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
        justifyContent: 'space-between'
    },
    title: { color: COLORS.text, fontSize: SIZES.xl, ...FONTS.bold },
    content: { padding: SIZES.spacing_xl },
    statsContainer: { marginBottom: SIZES.spacing_xl },
    statsRow: { flexDirection: 'row-reverse', gap: 12, marginBottom: 12 },
    statCard: {
        flex: 1,
        backgroundColor: COLORS.surface,
        borderRadius: SIZES.radius_lg,
        padding: SIZES.spacing_md,
        flexDirection: 'row-reverse',
        alignItems: 'center',
        ...SHADOWS.small
    },
    statIconContainer: {
        width: 45, height: 45,
        borderRadius: 22.5,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 12
    },
    statContent: { flex: 1, alignItems: 'flex-end' },
    statValue: { color: COLORS.text, fontSize: SIZES.md, ...FONTS.bold },
    statTitle: { color: COLORS.textMuted, fontSize: SIZES.xs, ...FONTS.regular },
});
