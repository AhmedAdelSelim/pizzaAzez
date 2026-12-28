'use client';

import { useParams } from 'next/navigation';
import EmptyState from '@/components/EmptyState';
import FoodCard from '@/components/FoodCard';
import PageHeader from '@/components/PageHeader';
import LoadError from '@/components/LoadError';
import PageLoading from '@/components/PageLoading';
import PizzaCarousel from '@/components/PizzaCarousel';
import { useMenu } from '@/context/MenuContext';
import { useAddToCart } from '@/hooks/useAddToCart';

export default function CategoryPage() {
    const { id } = useParams();
    const { categories, getByCategory, isLoading, error, fetchMenu } = useMenu();
    const addToCart = useAddToCart();

    const category = categories.find((c) => String(c.id) === String(id));
    const items = getByCategory(category?.id);

    return (
        <main className="flex flex-1 flex-col">
            <PageHeader
                title={
                    <span className="flex items-center gap-2">
                        <span>{category?.icon}</span>
                        <span>{category?.name || 'القسم'}</span>
                    </span>
                }
                action={isLoading || error ? null : <span className="text-xs text-muted">{items.length} صنف</span>}
            />

            {isLoading ? (
                <PageLoading />
            ) : error ? (
                <LoadError message={error} onRetry={fetchMenu} />
            ) : items.length === 0 ? (
                <EmptyState
                    icon="restaurant-outline"
                    title="قريباً"
                    message="أصناف القسم ده لسه بتتحضّر."
                />
            ) : (
                <>
                    <PizzaCarousel items={items} />
                    <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-3 lg:grid-cols-4">
                        {items.map((item) => (
                            <FoodCard key={item.id} item={item} onAddToCart={addToCart} />
                        ))}
                    </div>
                </>
            )}
        </main>
    );
}
