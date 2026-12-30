import React from 'react';
import UnifiedCalculator from '../components/features/calculator/UnifiedCalculator';

export default function UnifiedCalculatorPage({ initialMode = 'one_day', onOpenSettings, onOpenVehicles }) {
  return (
    <UnifiedCalculator
      initialMode={initialMode}
      onOpenSettings={onOpenSettings}
      onOpenVehicles={onOpenVehicles}
    />
  );
}
